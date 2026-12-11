import json
from pathlib import Path

from app.services.mood_service import analyze_mood

# ai-server 폴더에서 실행: python -m tests.test_mood
result = analyze_mood(str(Path(__file__).parent / "test.png"))

print(json.dumps(result, indent=4, ensure_ascii=False))