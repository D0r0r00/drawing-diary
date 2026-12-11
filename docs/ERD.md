# ERD (DB 설계)

PostgreSQL. 실제 운영 스키마(JPA 엔티티 + `infra/migrate-login-id.sql`)를 기준으로 그렸다.
GitHub에서 열면 아래 다이어그램이 그림으로 보인다.

```mermaid
erDiagram
    users ||--o{ follows : "follower / following"
    users ||--o{ categories : owns
    users ||--o{ drawing_rooms : "owner"
    users ||--o{ room_members : joins
    users ||--o{ room_invites : "sender / receiver"
    users ||--o{ diary_collaborators : writes
    users ||--o{ likes : presses
    users ||--o{ comments : writes
    users ||--o{ notifications : "receiver / sender"
    users ||--o{ images : uploads

    drawing_rooms ||--o{ room_members : has
    drawing_rooms ||--o{ room_invites : has
    drawing_rooms ||--o{ diaries : "published as"

    diaries ||--|{ diary_collaborators : "co-authored by"
    diaries ||--o{ likes : receives
    diaries ||--o{ comments : receives
    diaries ||--o| ai_scores : "scored"
    diaries ||--o{ diary_tags : tagged
    tags ||--o{ diary_tags : ""
    categories |o--o{ diaries : classifies
    themes |o--o{ diaries : ""

    users {
        bigint user_id PK
        varchar login_id UK "로그인 아이디, 소문자"
        varchar email "선택, 중복 허용"
        varchar password "bcrypt"
        varchar nickname UK
        varchar profile_img_url
        varchar bio
        timestamp deleted_at "soft delete"
    }
    follows {
        bigint follow_id PK
        bigint follower_id FK
        bigint following_id FK
    }
    drawing_rooms {
        bigint room_id PK
        bigint owner_id FK
        varchar status "WAITING / DRAWING / FINISHED"
        bytea canvas_data "작업 중 임시 저장"
        varchar title
        text content
        timestamp deleted_at "soft delete"
    }
    room_members {
        bigint id PK
        bigint room_id FK
        bigint user_id FK
        timestamp joined_at
    }
    room_invites {
        bigint invite_id PK
        bigint room_id FK
        bigint sender_id FK
        bigint receiver_id FK
        varchar status "PENDING / ACCEPT / REJECT"
    }
    diaries {
        bigint diary_id PK
        bigint room_id FK
        bigint category_id FK
        bigint theme_id FK
        varchar title
        text content
        varchar final_img_url "완성 그림"
        bytea canvas_data
        varchar visibility "PUBLIC / FOLLOWERS_ONLY / PRIVATE"
    }
    diary_collaborators {
        bigint id PK
        bigint diary_id FK
        bigint user_id FK
    }
    categories {
        bigint category_id PK
        bigint user_id FK
        varchar name
    }
    tags {
        bigint tag_id PK
        varchar name UK
    }
    diary_tags {
        bigint id PK
        bigint diary_id FK
        bigint tag_id FK
    }
    likes {
        bigint like_id PK
        bigint diary_id FK
        bigint user_id FK
    }
    comments {
        bigint comment_id PK
        bigint diary_id FK
        bigint user_id FK
        text content
    }
    ai_scores {
        bigint score_id PK
        bigint diary_id FK "UNIQUE, 일기당 1개"
        int relevance_score
        int color_score
        int total_score "랭킹 점수"
        int theme_score "미사용, 항상 0"
        text ai_comment "AI 피드백"
    }
    notifications {
        bigint notification_id PK
        bigint receiver_id FK
        bigint sender_id FK
        varchar type "FOLLOW / LIKE / COMMENT / ROOM_INVITE"
        bigint target_id "diary_id 또는 room_id"
        boolean is_read
    }
    images {
        bigint image_id PK
        bigint uploader_id FK
        bytea data
        varchar content_type
    }
    themes {
        bigint theme_id PK
        varchar title
        date start_date
        date end_date
    }
```

## 테이블 목록

| 테이블 | 역할 |
|---|---|
| `users` | 회원. 로그인은 `login_id`(소문자, UNIQUE). 탈퇴는 `deleted_at`을 채우는 soft delete |
| `follows` | 팔로우(단방향). `(follower_id, following_id)` UNIQUE, 자기 자신 팔로우는 CHECK로 금지 |
| `drawing_rooms` | 함께 그리는 방. 발행 전 작업 상태(`canvas_data`·`title`·`content`)를 임시 저장 |
| `room_members` | 방 참여자. `(room_id, user_id)` UNIQUE |
| `room_invites` | 방 초대 |
| `diaries` | 발행된 그림일기. 방 하나에서 하나가 생긴다 |
| `diary_collaborators` | 일기 공동 작성자. 발행 시점의 방 멤버를 복사. **가장 먼저 등록된 사람이 화면에 보이는 작성자** |
| `categories` | 사용자별 일기 분류. `(user_id, name)` UNIQUE |
| `tags`, `diary_tags` | 태그 사전과 일기-태그 연결 |
| `likes` | 좋아요. `(diary_id, user_id)` UNIQUE |
| `comments` | 댓글 |
| `ai_scores` | AI 점수. 일기당 1개. `total_score = relevance×0.5 + color×0.3 + 좋아요점수×0.2` |
| `notifications` | 알림. `target_id`는 종류에 따라 일기 id 또는 방 id |
| `images` | 업로드·AI 생성 이미지 바이너리. `/api/images/{id}`로 서빙 |
| `themes` | 주제 일기용으로 만든 테이블. 현재 화면에서 쓰지 않음 |

## 설계 메모

- **방과 일기를 나눈 이유.** 그리는 동안의 상태(멤버, 초대, 임시 저장)는 `drawing_rooms`에, 발행된 결과물은 `diaries`에 둔다. 공동 작성자는 발행 시점에 고정된다.
- **삭제 방식.** `users`와 `drawing_rooms`는 soft delete다. 탈퇴한 사람의 일기·댓글이 남아도 참조가 깨지지 않게 하려는 것이다. `diaries`는 하드 삭제하며, 그 전에 자식 행(댓글·좋아요·점수·태그·협업자)을 먼저 지운다.
- **실시간 드로잉은 DB를 거치지 않는다.** 획은 WebSocket으로 중계만 되고, 저장은 `drawing_rooms.canvas_data`에 주기적으로 한다.
- **시간대.** `created_at` 등은 UTC로 저장하고, 날짜로 묶어 보여줄 때만 KST로 바꾼다.
