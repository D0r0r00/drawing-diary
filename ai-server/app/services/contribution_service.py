import math


def analyze_contribution(participants: list[dict]):

    if not participants:
        raise ValueError(
            "참여자 정보가 없습니다."
        )

    user_ids = [
        participant["userId"]
        for participant in participants
    ]

    if len(user_ids) != len(set(user_ids)):
        raise ValueError(
            "중복된 사용자 ID가 존재합니다."
        )

    # ==========================================
    # 1. 전체 작업량 계산
    # ==========================================

    total_strokes = sum(
        participant["strokeCount"]
        for participant in participants
    )

    total_area = sum(
        participant["drawingArea"]
        for participant in participants
    )

    # ==========================================
    # 2. 참여자별 기여도 계산
    # ==========================================

    results = []

    contribution_values = []

    for participant in participants:

        user_id = participant["userId"]
        stroke_count = participant["strokeCount"]
        drawing_area = participant["drawingArea"]

        # 획 수 비율
        stroke_ratio = (
            stroke_count / total_strokes
            if total_strokes > 0
            else 0
        )

        # 작업 면적 비율
        area_ratio = (
            drawing_area / total_area
            if total_area > 0
            else 0
        )

        # 최종 기여 비중
        if total_strokes > 0 and total_area > 0:
            contribution = (
                0.5 * stroke_ratio
                + 0.5 * area_ratio
            )

        elif total_strokes > 0:
            contribution = stroke_ratio

        elif total_area > 0:
            contribution = area_ratio

        else:
            contribution = 0

        contribution_values.append(
            contribution
        )

        results.append({
            "userId": user_id,
            "strokeCount": stroke_count,
            "drawingArea": drawing_area,
            "strokeRatio": round(
                stroke_ratio, 4
            ),
            "areaRatio": round(
                area_ratio, 4
            ),
            "contributionRatio": round(
                contribution, 4
            )
        })

    # ==========================================
    # 3. 협업 기여 균형 계산
    # ==========================================

    participant_count = len(participants)

    if participant_count == 1:
        balance_score = None

    elif total_strokes == 0 and total_area == 0:
        balance_score = None

    else:
        entropy = -sum(
            value * math.log(value)
            for value in contribution_values
            if value > 0
        )

        balance_score = (
            entropy / math.log(participant_count)
        )

        balance_score = round(
            min(1.0, max(0.0, balance_score)),
            4
        )

    # ==========================================
    # 4. 결과 반환
    # ==========================================

    return {
        "totalParticipants": participant_count,
        "totalStrokes": total_strokes,
        "totalDrawingArea": round(
            total_area, 4
        ),
        "participants": results,
        "balanceScore": balance_score
    }