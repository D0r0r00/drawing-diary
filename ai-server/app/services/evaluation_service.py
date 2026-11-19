# ==========================================
# AI 그림일기 종합 평가 서비스
# ==========================================

RELEVANCE_WEIGHT = 0.5
VISUAL_WEIGHT = 0.3
CONTRIBUTION_WEIGHT = 0.2


def clamp(value, minimum=0, maximum=100):
    return max(minimum, min(maximum, value))


# ==========================================
# 1. 시각적 특성 점수 계산
# ==========================================

def calculate_visual_score(visual):

    color_ratio = visual["colorRatio"]
    color_entropy = visual["colorEntropy"]
    pixel_coverage = visual["pixelCoverage"]

    # 임시 점수 산정 기준
    # 정량 분석값을 100점 척도로 변환
    color_score = clamp(color_ratio * 100)
    entropy_score = clamp(color_entropy * 100)

    # 일정 수준 이상의 화면 점유율은 동일하게 처리
    coverage_score = clamp(
        pixel_coverage / 0.5 * 100
    )

    visual_score = (
        color_score * 0.4
        + entropy_score * 0.3
        + coverage_score * 0.3
    )

    return round(visual_score, 2)


# ==========================================
# 2. 시각적 특성 분석 리포트
# ==========================================

def generate_visual_report(visual):

    color_ratio = visual["colorRatio"]
    color_entropy = visual["colorEntropy"]
    pixel_coverage = visual["pixelCoverage"]

    reports = []

    if color_ratio >= 0.6:
        reports.append(
            "그림 영역에 색상이 비교적 넓게 사용되었어요."
        )
    elif color_ratio >= 0.3:
        reports.append(
            "그림에 색상과 선이 함께 사용되었어요."
        )
    else:
        reports.append(
            "선 중심의 표현이 많이 사용되었어요."
        )

    if color_entropy >= 0.6:
        reports.append(
            "여러 색상 구간이 고르게 사용되었어요."
        )
    else:
        reports.append(
            "일부 색상을 중심으로 그림이 표현되었어요."
        )

    if pixel_coverage >= 0.5:
        reports.append(
            "화면의 여러 영역에 그림이 표현되어 있어요."
        )
    else:
        reports.append(
            "그림이 화면의 일부 영역에 집중되어 있어요."
        )

    return " ".join(reports)


# ==========================================
# 3. 그림 전달력 분석 리포트
# ==========================================

def generate_relevance_report(relevance):

    score = relevance["relevanceScore"]

    matched = relevance.get(
        "matchedElements", []
    )

    if score >= 85:
        message = (
            "일기의 주요 내용이 그림에 잘 표현되어 있어요."
        )

    elif score >= 60:
        message = (
            "일기의 핵심 장면이 그림에 어느 정도 표현되어 있어요."
        )

    else:
        message = (
            "일기의 내용과 그림 사이에 차이가 있는 것으로 분석되었어요."
        )

    if matched:
        elements = ", ".join(matched)

        message += (
            f" 그림에서 확인된 핵심 요소는 {elements}입니다."
        )

    return message


# ==========================================
# 4. 협업 기여도 분석 리포트
# ==========================================

def generate_contribution_report(contribution):

    balance = contribution["balanceScore"]

    if balance is None:
        return (
            "참여 인원이 한 명이거나 작업 데이터가 없어 "
            "기여 균형을 평가할 수 없어요."
        )

    if balance >= 0.85:
        return (
            "참여자들의 작업량이 비교적 고르게 분배되었어요."
        )

    elif balance >= 0.6:
        return (
            "여러 참여자가 작업에 기여했지만 "
            "참여 비중에는 차이가 있어요."
        )

    else:
        return (
            "일부 참여자의 작업 비중이 상대적으로 높게 나타났어요."
        )


# ==========================================
# 5. 종합 평가 결과 생성
# ==========================================

def generate_evaluation(
    relevance,
    visual,
    contribution
):

    # 그림 전달력
    relevance_score = clamp(
        relevance["relevanceScore"]
    )

    # 시각적 특성
    visual_score = calculate_visual_score(
        visual
    )

    # 협업 기여도
    balance = contribution["balanceScore"]

    # 한 명이거나 작업 데이터가 없으면
    # 임의의 점수를 부여하지 않음
    if balance is None:
        contribution_score = None
        total_score = None

    else:
        contribution_score = clamp(
            balance * 100
        )

        # 종합 점수 계산
        total_score = (
            relevance_score * RELEVANCE_WEIGHT
            + visual_score * VISUAL_WEIGHT
            + contribution_score * CONTRIBUTION_WEIGHT
        )

        total_score = round(
            total_score, 2
        )

    # 각 항목별 분석 리포트
    relevance_report = generate_relevance_report(
        relevance
    )

    visual_report = generate_visual_report(
        visual
    )

    contribution_report = generate_contribution_report(
        contribution
    )

    return {
        "totalScore": total_score,

        "scores": {
            "relevanceScore": relevance_score,
            "visualScore": visual_score,
            "contributionScore": contribution_score
        },

        "weights": {
            "relevance": 0.5,
            "visual": 0.3,
            "contribution": 0.2
        },

        "report": {
            "relevance": relevance_report,
            "visual": visual_report,
            "contribution": contribution_report
        },

        "details": {
            "relevance": relevance,
            "visual": visual,
            "contribution": contribution
        }
    }