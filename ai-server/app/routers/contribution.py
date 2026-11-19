from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.contribution_service import (
    analyze_contribution
)


router = APIRouter(
    prefix="/api/ai",
    tags=["AI Contribution"]
)


# ==========================================
# 1. 참여자 정보
# ==========================================

class ParticipantData(BaseModel):

    userId: int

    strokeCount: int = Field(
        ge=0
    )

    drawingArea: float = Field(
        ge=0
    )


# ==========================================
# 2. 요청 데이터
# ==========================================

class ContributionRequest(BaseModel):

    participants: list[ParticipantData] = Field(
        min_length=1
    )


# ==========================================
# 3. 협업 기여도 분석 API
# ==========================================

@router.post("/contribution")
def evaluate_contribution(
    request: ContributionRequest
):

    try:

        participants = [
            participant.model_dump()
            for participant in request.participants
        ]

        result = analyze_contribution(
            participants
        )

        return result

    except ValueError as e:

        raise HTTPException(
            status_code=400,
            detail=str(e)
        )