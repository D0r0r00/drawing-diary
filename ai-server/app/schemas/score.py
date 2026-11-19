from pydantic import BaseModel, Field


class ScoreResponse(BaseModel):

    relevanceScore: int = Field(
        ge=0,
        le=100
    )

    colorScore: int = Field(
        ge=0,
        le=100
    )

    feedback: str