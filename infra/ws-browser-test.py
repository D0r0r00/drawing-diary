#!/usr/bin/env python3
"""ws-test.html을 브라우저 탭 두 개에 띄워 실시간 드로잉을 눈으로 확인하는 자동 검증(Playwright).

실행 (로컬 백엔드가 http://localhost:8080 에 떠 있어야 한다):
    pip install playwright pillow
    python infra/ws-browser-test.py --out ./ws-browser-results

  * 브라우저는 설치된 Microsoft Edge(channel=msedge)를 쓴다. Playwright 전용 브라우저를 받지 않아도
    된다. Chrome을 쓰려면 --channel chrome.
  * 로컬 서버 전용이다. 테스트용 계정 2개와 방 1개를 REST API로 새로 만든다.

확인하는 것:
  1. 탭1에서 선을 그으면 탭2 캔버스에 나타난다 (스크린샷 픽셀 비교)
  2. 반대로 탭2에서 그으면 탭1에 나타난다
  3. 탭1이 캔버스를 저장(PUT)한 뒤 새로 접속한 탭3에 기존 그림이 보인다
결과 스크린샷은 --out 폴더에 남는다.
"""
import argparse
import functools
import http.server
import json
import pathlib
import sys
import threading
import time
import urllib.request
import uuid

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE_DIR = ROOT / "backend" / "src" / "test" / "resources"
RESULTS = []


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok)))
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f"  — {detail}" if detail else ""))


def api(base, method, path, token=None, body=None):
    req = urllib.request.Request(base + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(req) as res:
        raw = res.read().decode()
        return json.loads(raw) if raw else None


def new_account(base):
    login_id = "wsb" + uuid.uuid4().hex[:12]
    api(base, "POST", "/api/auth/signup", body={"loginId": login_id, "password": "password123", "nickname": login_id})
    body = api(base, "POST", "/api/auth/login", body={"loginId": login_id, "password": "password123"})
    return body["accessToken"], body["userId"]


def serve_page_dir(port):
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    handler = functools.partial(QuietHandler, directory=str(PAGE_DIR))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def shot(page, path):
    """뒤에 가려진 탭은 브라우저가 화면 갱신을 멈춰 캡처가 끝나지 않는다. 앞으로 가져온 뒤 찍는다."""
    page.bring_to_front()
    page.locator("#board").screenshot(path=str(path))


def ink_pixels(path_before, path_after):
    """두 스크린샷의 달라진 픽셀 수."""
    diff = ImageChops.difference(Image.open(path_before).convert("RGB"), Image.open(path_after).convert("RGB"))
    return sum(1 for px in diff.getdata() if max(px) > 40)


def non_white_pixels(path):
    return sum(1 for px in Image.open(path).convert("RGB").getdata() if min(px) < 200)


def open_tab(context, page_url, base, token, room_id):
    page = context.new_page()
    page.goto(page_url)
    page.fill("#baseUrl", base)
    page.fill("#token", token)
    page.fill("#roomId", str(room_id))
    page.click("#connectBtn")
    page.wait_for_function("document.body.dataset.status === 'connected'", timeout=15000)
    return page


def draw_line(page, start, end, steps=15):
    box = page.locator("#board").bounding_box()
    page.mouse.move(box["x"] + start[0], box["y"] + start[1])
    page.mouse.down()
    for i in range(1, steps + 1):
        t = i / steps
        page.mouse.move(box["x"] + start[0] + (end[0] - start[0]) * t,
                        box["y"] + start[1] + (end[1] - start[1]) * t)
    page.mouse.up()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:8080")
    ap.add_argument("--port", type=int, default=5500)
    ap.add_argument("--out", default="ws-browser-results")
    ap.add_argument("--channel", default="msedge")
    ap.add_argument("--headed", action="store_true")
    args = ap.parse_args()
    if "localhost" not in args.base and "127.0.0.1" not in args.base:
        sys.exit("로컬 서버 전용입니다(계정과 방을 새로 만든다).")
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    token1, user1 = new_account(args.base)
    token2, user2 = new_account(args.base)
    room_id = api(args.base, "POST", "/api/rooms", token1)["roomId"]
    api(args.base, "POST", f"/api/rooms/{room_id}/invite", token1, {"invitedUserIds": [user2]})
    api(args.base, "POST", f"/api/rooms/{room_id}/join", token2)
    print(f"방 {room_id}: 탭1=user {user1}, 탭2=user {user2}\n")

    server = serve_page_dir(args.port)
    page_url = f"http://localhost:{args.port}/ws-test.html"
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(channel=args.channel, headless=not args.headed)
            context = browser.new_context(viewport={"width": 900, "height": 800})

            tab1 = open_tab(context, page_url, args.base, token1, room_id)
            tab2 = open_tab(context, page_url, args.base, token2, room_id)
            check("탭 두 개 모두 연결", True)

            # 1. 탭1 → 탭2
            shot(tab2, str(out / "1-tab2-before.png"))
            draw_line(tab1, (60, 60), (540, 340))
            tab2.wait_for_function("Number(document.getElementById('received').textContent) >= 1", timeout=5000)
            time.sleep(0.3)
            shot(tab1, str(out / "1-tab1-drawn.png"))
            shot(tab2, str(out / "1-tab2-after.png"))
            changed = ink_pixels(out / "1-tab2-before.png", out / "1-tab2-after.png")
            check("탭1에서 그은 선이 탭2 캔버스에 나타남", changed > 300, f"달라진 픽셀 {changed}")

            # 2. 탭2 → 탭1 (반대 방향)
            shot(tab1, str(out / "2-tab1-before.png"))
            tab2.fill("#color", "#1c7ed6")
            draw_line(tab2, (540, 60), (60, 340))
            tab1.wait_for_function("Number(document.getElementById('received').textContent) >= 1", timeout=5000)
            time.sleep(0.3)
            shot(tab1, str(out / "2-tab1-after.png"))
            changed = ink_pixels(out / "2-tab1-before.png", out / "2-tab1-after.png")
            check("탭2에서 그은 선이 탭1 캔버스에 나타남(양방향)", changed > 300, f"달라진 픽셀 {changed}")

            echoed = tab1.locator("#received").text_content()
            check("내가 보낸 획의 되울림은 무시(탭1이 받은 획 = 탭2가 그은 1개)", echoed == "1", f"받은 획 {echoed}")

            # 3. 저장 후 나중에 접속한 탭에 기존 그림이 보이는가
            tab1.click("#saveBtn")
            tab1.wait_for_function("document.body.dataset.saved === '200'", timeout=10000)
            tab2.click("#disconnectBtn")
            tab2.close()
            tab3 = open_tab(context, page_url, args.base, token2, room_id)
            time.sleep(0.5)
            shot(tab3, str(out / "3-tab2-rejoined.png"))
            ink = non_white_pixels(out / "3-tab2-rejoined.png")
            check("나중에 접속한 탭에 기존 그림이 보임", ink > 300, f"그림 픽셀 {ink}")

            # 재접속 후에도 실시간이 계속 이어지는가
            shot(tab3, str(out / "4-tab2-before-live.png"))
            tab1.fill("#color", "#2f9e44")
            draw_line(tab1, (300, 30), (300, 380))
            tab3.wait_for_function("Number(document.getElementById('received').textContent) >= 1", timeout=5000)
            time.sleep(0.3)
            shot(tab3, str(out / "4-tab2-after-live.png"))
            changed = ink_pixels(out / "4-tab2-before-live.png", out / "4-tab2-after-live.png")
            check("재접속한 탭도 이후 획을 실시간으로 받음", changed > 200, f"달라진 픽셀 {changed}")

            browser.close()
    finally:
        server.shutdown()

    passed = sum(1 for _, ok in RESULTS if ok)
    print(f"\n결과: {passed} PASS / {len(RESULTS) - passed} FAIL   스크린샷: {out.resolve()}")
    return 0 if passed == len(RESULTS) else 1


if __name__ == "__main__":
    sys.exit(main())
