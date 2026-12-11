from pathlib import Path

from app.services.visual_service import analyze_image

# ai-server 폴더에서 실행: python -m tests.test_visual
result = analyze_image(str(Path(__file__).parent / "test.png"))

print(result)