# 🎨 Drawing Diary

> **건국대학교 컴퓨터공학부 졸업프로젝트 결과물**

친구와 한 캔버스에 함께 그리고, AI의 도움을 받아 그림일기를 완성하는 소셜 그림일기 서비스입니다.

| 항목 | 내용 |
|---|---|
| 교과목명 | 졸업프로젝트2(종합설계) |
| 연도 / 학기 | 2026년 2학기 |
| 팀명 | 2조 (졸업하고싶조) |
| 저장소 | https://github.com/D0r0r00/drawing-diary |

## 팀원

| 이름 | 역할 |
|---|---|
| 박연우 | Frontend |
| 최민석 | Backend |
| 박지영 | AI Server |
| 이유진 | DB / Infra |

## 배포 주소

| 구성 | 주소 | 플랫폼 |
|---|---|---|
| 웹 (프론트엔드) | https://1462kcal.github.io/drawing-diary-frontend/ | GitHub Pages |
| API 서버 (백엔드) | https://drawing-diary-production.up.railway.app | Railway |
| AI 서버 | https://drawing-diary.onrender.com | Render (무료 티어라 첫 요청에 약 1분 걸릴 수 있음) |

## 주요 기능

### 함께 그리는 그림일기
- **그림 방(Room):** 방을 만들고 친구를 초대해 같은 캔버스에서 함께 그립니다.
- **작업 상태 임시 저장:** 그리던 캔버스·제목·본문을 방에 저장해 두고, 다른 멤버가 이어서 불러올 수 있습니다.
- **캔버스 도구:** 펜, 지우개, 스포이드, 최근 색상, 레이어(표시·투명도·순서), 실행 취소/다시 실행.
- **발행:** 공개 범위(전체 공개 / 팔로워 공개 / 비공개), 카테고리, 태그를 정해 일기로 발행합니다. 발행 시점의 방 멤버가 공동 작성자가 됩니다.

### AI 기능
- **선화 가이드:** 일기 내용을 바탕으로 웹툰형·컬러링북형·애니메이션형 밑그림 3종을 동시에 생성합니다.
- **AI 점수:** 완성한 그림과 일기 내용의 연관성(relevance)과 색채(color)를 평가하고 코멘트를 남깁니다.
- **무드 트래커:** 그림의 명도·채도로 감정 상태를 분석해 월별 차트로 보여줍니다.
- **일기 쓸 거리 제안:** 그림의 색 분포를 보고 일기 질문을 추천합니다.

### 소셜
- 팔로우, 팔로잉 피드, 탐색 피드, 홈 랜덤 추천
- 좋아요, 댓글(작성·수정·삭제), 알림(팔로우·좋아요·댓글·방 초대)
- 프로필(소개, 활동 잔디, 작성한 일기), 사용자 검색, 태그 검색

### 랭킹
- AI 점수와 좋아요를 합친 점수로 전체 랭킹, 친구 랭킹, 내 순위를 제공합니다.
- 점수 공식: `relevance × 0.5 + color × 0.3 + min(좋아요 × 5, 100) × 0.2`

## 시스템 구성

```
 [ 웹 브라우저 ]
       │  React (GitHub Pages)
       ▼
 [ API 서버 ]  Spring Boot (Railway) ──── PostgreSQL / Redis
       │
       ▼
 [ AI 서버 ]   FastAPI + Google Gemini (Render)
```

프론트엔드는 API 서버만 호출합니다. AI 서버 호출, 이미지 저장, 점수 계산은 API 서버가 맡습니다.

## 기술 스택

| 영역 | 사용 기술 |
|---|---|
| Frontend | React 19, TypeScript, Vite, Zustand, Konva / react-konva, React Router |
| Backend | Java 21, Spring Boot 3.5, Spring Security + JWT, Spring Data JPA, Redis |
| AI Server | Python, FastAPI, Google Gemini (google-genai), OpenCV, Pillow |
| DB / Infra | PostgreSQL, Redis, Docker Compose, Railway, Render, GitHub Pages |

## 폴더 구조

```
drawing-diary/
├── front/       # 웹 프론트엔드 (React + Vite)
├── backend/     # API 서버 (Spring Boot)
├── ai-server/   # AI 서버 (FastAPI)
├── infra/       # Docker Compose, 시드·마이그레이션 SQL, 통합 테스트
└── docs/        # API 명세 (API.md) 등 설계 문서
```

## 로컬 실행

### 1. DB와 Redis
```bash
cp .env.example .env        # 값 채우기
cd infra && docker-compose up -d
```

### 2. 백엔드 (Java 21)
```bash
cd backend
./gradlew bootRun --args='--spring.profiles.active=local'
```
`http://localhost:8080` 에서 실행됩니다. DB 비밀번호와 JWT 시크릿은 `backend/src/main/resources/application-local.properties` 또는 환경변수(`DB_PASSWORD`, `JWT_SECRET`)로 넣습니다. AI 서버 주소는 `AI_SERVER_URL`로 바꿀 수 있습니다(기본값: 배포된 AI 서버).

### 3. AI 서버 (Python)
```bash
cd ai-server
python -m venv venv && source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
`GEMINI_API_KEY` 환경변수가 필요합니다. `http://localhost:8000/docs` 에서 API를 시험할 수 있습니다.

### 4. 프론트엔드 (Node.js)
```bash
cd front
npm ci
npm run dev
```
API 서버 주소는 `front/src/api/config.ts`에 있습니다.

### 테스트 계정
시드 데이터(`infra/seed-full-scenario.sql`)를 넣으면 아이디 `test3`, `seed_yuna` 등으로 로그인할 수 있습니다(비밀번호 `password123`). 자세한 내용은 [infra/SEED-ACCOUNTS.md](infra/SEED-ACCOUNTS.md)를 참고하세요.

## 문서
- [API 명세](docs/API.md)
- [ERD (DB 설계)](docs/ERD.md)
- [테스트 계정과 시드 데이터](infra/SEED-ACCOUNTS.md)
- [AI 서버](ai-server/README.md)
