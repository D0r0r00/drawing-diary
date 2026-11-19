from io import BytesIO
from PIL import Image, UnidentifiedImageError


def normalize_to_png(image_bytes: bytes) -> bytes:
    """
    Gemini가 JPEG, WebP 등의 이미지를 반환하더라도
    PNG 형식으로 변환하여 반환한다.
    """

    if not image_bytes:
        raise ValueError("생성된 이미지 데이터가 비어 있습니다.")

    try:
        with Image.open(BytesIO(image_bytes)) as image:
            image.load()

            output = BytesIO()

            image.convert(
                "RGBA" if "A" in image.getbands() else "RGB"
            ).save(
                output,
                format="PNG"
            )

            return output.getvalue()

    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ValueError(
            "생성된 이미지가 유효한 이미지 파일이 아닙니다."
        ) from exc