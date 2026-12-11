# AI Server

FastAPI + Google Gemini. 프론트는 이 서버를 직접 부르지 않고, 백엔드(Spring Boot)가 대신 호출한다.
배포: https://drawing-diary.onrender.com (Render 무료 티어라 유휴 후 첫 요청에 약 1분 걸릴 수 있음)

## 환경 설정
```bash
python -m venv venv
source venv/bin/activate      # Mac/Linux
venv\Scripts\activate         # Windows
pip install -r requirements.txt
```
환경변수 `GEMINI_API_KEY`가 필요하다.

## 서버 실행
```bash
uvicorn app.main:app --reload --port 8000
```
→ http://localhost:8000/docs 에서 API 테스트 UI 자동 제공

## API 목록
| Method | URL | 기능 | 백엔드 연동 |
|--------|-----|------|------|
| GET | `/` | 헬스체크 | |
| POST | `/api/ai/guide` | 일기 내용으로 선화 가이드 이미지 생성 (스타일 1~3) | `POST /api/rooms/{id}/ai-guide` |
| POST | `/api/ai/score` | 일기-그림 관련성·색채 점수와 피드백 | `POST /api/diaries/{id}/ai-score` |
| POST | `/api/ai/mood` | 그림 무드(명도·채도·감정 지수·주요 색) | `POST /api/diaries/{id}/ai-mood` |
| POST | `/api/ai/visual` | 그림 시각 특성(색 비율·다양성·구도) | `POST /api/diaries/{id}/ai-visual` |
| POST | `/api/ai/relevance` | 그림이 일기 요소를 얼마나 표현했는지 | `POST /api/diaries/{id}/ai-relevance` |
| POST | `/api/ai/contribution` | 참여자별 획 수·면적으로 협업 기여도 | 미연동 |
| POST | `/api/ai/integrated` | 관련성 + 시각 + 기여도 종합 평가 | 미연동 |
| POST | `/ai/shorts` | 그림과 일기로 15초 MP4 쇼츠 생성 | 미연동 |

요청·응답 형식은 서버의 `/docs`(OpenAPI)에서 볼 수 있다. 백엔드 쪽 명세는 [docs/API.md](../docs/API.md)의 AI 절 참고.

## 테스트 스크립트
`tests/` 폴더에 있다. **ai-server 폴더에서** 모듈로 실행한다(`app` 패키지를 불러오기 때문).
```bash
python -m tests.test_mood          # tests/test.png 무드 분석 (OpenCV)
python -m tests.test_visual        # tests/test.png 시각 특성 (OpenCV)
python -m tests.test_consistency   # 같은 그림일기를 Gemini로 5회 평가해 점수 편차 확인
```
`tests/consistency_result.json`은 `test_consistency` 실행 결과(5회 점수와 편차)를 남긴 것이다.
