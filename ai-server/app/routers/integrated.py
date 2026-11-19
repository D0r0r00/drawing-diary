import json
import os
import tempfile

from fastapi import (
    APIRouter,
    UploadFile,
    File,
    Form,
    HTTPException
)

from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from app.services.relevance_service import evaluate_relevance
from app.services.visual_service import analyze_image
from app.services.contribution_service import analyze_contribution

from app.routers.contribution import ContributionRequest
from app.services.evaluation_service import (
    generate_evaluation
)

router = APIRouter(
    prefix="/api/ai",
    tags=["AI Integrated"]
)


# ==========================================
# 1. 통합 AI 평가 API
# ==========================================

@router.post("/integrated")
async def evaluate_integrated(
    text: str = Form(...),
    image: UploadFile = File(...),
    participants: str = Form(...)
):

    # ==========================================
    # 2. 일기 텍스트 검증
    # ==========================================

    if not text.strip():
        raise HTTPException(
            status_code=400,
            detail="일기 내용을 입력하세요."
        )

    # ==========================================
    # 3. 이미지 형식 검증
    # ==========================================

    allowed_types = [
        "image/png",
        "image/jpeg",
        "image/webp"
    ]

    if image.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="지원하지 않는 이미지 형식입니다."
        )

    # 이미지 크기 제한
    MAX_IMAGE_SIZE = 10 * 1024 * 1024

    image_bytes = await image.read(
        MAX_IMAGE_SIZE + 1
    )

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

    # ==========================================
    # 4. 협업 데이터 검증
    # ==========================================

    try:
        participants_data = json.loads(
            participants
        )

        # 기존 ContributionRequest 구조 재사용
        validated_request = ContributionRequest(
            participants=participants_data
        )

        participant_list = [
            participant.model_dump()
            for participant in validated_request.participants
        ]

    except (json.JSONDecodeError, ValidationError, TypeError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="협업 데이터 형식이 올바르지 않습니다."
        )

    # ==========================================
    # 5. 임시 이미지 파일 생성
    # ==========================================

    temp_path = None

    try:

        with tempfile.NamedTemporaryFile(
            delete=False,
            suffix=".png"
        ) as temp_file:

            temp_file.write(image_bytes)
            temp_path = temp_file.name

        # ======================================
        # 6. 그림 전달력 평가
        # ======================================

        relevance_result = await run_in_threadpool(
            evaluate_relevance,
            text=text,
            image_bytes=image_bytes,
            mime_type=image.content_type
        )

        # ======================================
        # 7. 시각적 특성 분석
        # ======================================

        visual_result = await run_in_threadpool(
            analyze_image,
            temp_path
        )

        # ======================================
        # 8. 협업 기여도 분석
        # ======================================

        contribution_result = analyze_contribution(
            participant_list
        )

        # ======================================
        # 9. 통합 결과 반환
        # ======================================

        # ==========================================
        # 최종 종합 평가
        # ==========================================

        final_result = generate_evaluation(
            relevance=relevance_result,
            visual=visual_result,
            contribution=contribution_result
        )

        return final_result

    except ValueError as e:

        raise HTTPException(
            status_code=400,
            detail=str(e)
        )

    finally:

        # 임시 이미지 파일 삭제
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)