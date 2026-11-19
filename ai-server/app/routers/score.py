from fastapi import APIRouter, File, Form, UploadFile, HTTPException

from app.schemas.score import ScoreResponse
from app.services.score_service import score_diary


router = APIRouter(
    prefix="/api/ai",
    tags=["AI Score"]
)


@router.post("/score", response_model=ScoreResponse)
async def evaluate_diary(
    text: str = Form(...),
    image: UploadFile = File(...)
):

    # 1. 일기 내용 검증
    if not text.strip():
        raise HTTPException(
            status_code=400,
            detail="text는 비어 있을 수 없습니다."
        )

    # 2. 이미지 형식 검증
    if image.content_type not in [
        "image/jpeg",
        "image/png",
        "image/webp"
    ]:
        raise HTTPException(
            status_code=400,
            detail="지원하지 않는 이미지 형식입니다. jpeg, png, webp만 가능합니다."
        )

    # 3. 이미지 크기 검증 (최대 10MB)
    MAX_IMAGE_SIZE = 10 * 1024 * 1024

    image_bytes = await image.read(MAX_IMAGE_SIZE + 1)

    if not image_bytes:
        raise HTTPException(
            status_code=400,
            detail="이미지 파일이 비어 있습니다."
        )

    if len(image_bytes) > MAX_IMAGE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="이미지는 10MB 이하여야 합니다."
        )

    # 4. Gemini AI 평가 요청
    result = score_diary(
        text=text,
        image_bytes=image_bytes,
        mime_type=image.content_type
    )

    return result