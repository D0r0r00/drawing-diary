#!/usr/bin/env python3
"""배포된 백엔드의 실시간 드로잉 WebSocket(STOMP)을 점검하는 스모크 테스트.

실행:
    pip install websocket-client
    python infra/ws-smoke-test.py
    python infra/ws-smoke-test.py --base http://localhost:8080      # 로컬 서버

⚠️ 운영 데이터를 바꾸지 않는다.
  * HTTP는 로그인(POST /api/auth/login)과 GET만 보낸다. 방도 새로 만들지 않고 시드 방을 찾아 쓴다.
  * WebSocket으로 보내는 획은 서버가 중계만 하고 저장하지 않는다.

확인하는 것:
  1. /ws 핸드셰이크가 101 Switching Protocols로 올라오는가
  2. 같은 방 멤버 두 명이 각각 연결해, 한쪽이 보낸 획을 다른 쪽이 받는가
  3. 방 멤버가 아닌 계정의 구독이 거부되는가

시드 방은 infra/seed-full-scenario.sql 의 "작업 중인 방"을 쓴다. 기본 계정:
  owner seed_yuna / member seed_dohyun / 비멤버 seed_reader1 (비밀번호 password123)
방 번호는 초대받은 사람(seed_sora)의 ROOM_INVITE 알림에서 찾는다. 직접 지정하려면 --room-id.
"""
import argparse
import base64
import json
import os
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

try:
    import websocket  # websocket-client
except ImportError:
    sys.exit("websocket-client 가 필요합니다:  pip install websocket-client")

DEFAULT_BASE = "https://drawing-diary-production.up.railway.app"
RESULTS = []


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok), detail))
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f"  — {detail}" if detail else ""))
    return ok


# ───────────────────────────── HTTP (로그인 + GET만) ─────────────────────────────

def http(method, base, path, token=None, body=None):
    assert method in ("GET", "POST") and (method == "GET" or path == "/api/auth/login"), \
        "운영 데이터 보호: 로그인 외의 쓰기 요청은 보내지 않는다"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=90) as res:
            raw = res.read().decode()
            return res.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        return e.code, None


def login(base, login_id, password):
    status, body = http("POST", base, "/api/auth/login", body={"loginId": login_id, "password": password})
    if status != 200:
        return None
    return body["accessToken"], body["userId"]


def find_seed_room(base, owner_token, member_id, invitee_token):
    """초대 알림에서 방 후보를 모은 뒤, owner로 조회해 member가 들어 있는 방을 고른다."""
    status, notifications = http("GET", base, "/api/notifications", invitee_token)
    if status != 200:
        return None
    candidates = [n["targetId"] for n in notifications if n.get("type") == "ROOM_INVITE" and n.get("targetId")]
    for room_id in dict.fromkeys(candidates):
        status, room = http("GET", base, f"/api/rooms/{room_id}", owner_token)
        if status == 200 and any(m.get("userId") == member_id for m in room.get("members", [])):
            return room_id
    return None


# ───────────────────────────── WebSocket / STOMP ─────────────────────────────

def ws_url(base):
    parsed = urllib.parse.urlparse(base)
    scheme = "wss" if parsed.scheme == "https" else "ws"
    return f"{scheme}://{parsed.netloc}/ws"


def raw_handshake_status(base):
    """라이브러리 없이 업그레이드 요청을 직접 보내 상태 줄을 읽는다(101인지 확인용)."""
    parsed = urllib.parse.urlparse(base)
    https = parsed.scheme == "https"
    port = parsed.port or (443 if https else 80)
    sock = socket.create_connection((parsed.hostname, port), timeout=90)
    if https:
        sock = ssl.create_default_context().wrap_socket(sock, server_hostname=parsed.hostname)
    key = base64.b64encode(os.urandom(16)).decode()
    request = (f"GET /ws HTTP/1.1\r\nHost: {parsed.netloc}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
               f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n")
    sock.sendall(request.encode())
    status_line = sock.recv(1024).decode(errors="replace").split("\r\n", 1)[0]
    sock.close()
    return status_line


def frame(command, headers=None, body=""):
    lines = [command] + [f"{k}:{v}" for k, v in (headers or {}).items()]
    return "\n".join(lines) + "\n\n" + body + "\x00"


def parse_frame(raw):
    if raw in ("\n", "\r\n", ""):  # 하트비트
        return None, {}, ""
    head, _, body = raw.partition("\n\n")
    lines = head.strip("\n").split("\n")
    headers = dict(line.split(":", 1) for line in lines[1:] if ":" in line)
    return lines[0], headers, body.rstrip("\x00")


class Stomp:
    """테스트용 최소 STOMP 클라이언트. 순수 WebSocket 엔드포인트(/ws)에 붙는다."""

    def __init__(self, base, token):
        self.ws = websocket.create_connection(ws_url(base), timeout=30)
        connect_headers = {"accept-version": "1.2", "host": urllib.parse.urlparse(base).hostname,
                           "heart-beat": "0,0"}
        if token:
            connect_headers["Authorization"] = "Bearer " + token
        self.ws.send(frame("CONNECT", connect_headers))
        self.connect_command, self.connect_headers, _ = self.next_frame(10)

    def next_frame(self, timeout):
        deadline = time.time() + timeout
        while time.time() < deadline:
            self.ws.settimeout(max(0.1, deadline - time.time()))
            try:
                raw = self.ws.recv()
            except websocket.WebSocketTimeoutException:
                break
            except (websocket.WebSocketConnectionClosedException, ConnectionError, OSError):
                return "CLOSED", {}, ""
            command, headers, body = parse_frame(raw)
            if command:
                return command, headers, body
        return None, {}, ""

    def subscribe(self, room_id):
        self.ws.send(frame("SUBSCRIBE", {"id": "sub-0", "destination": f"/topic/rooms/{room_id}"}))

    def send_stroke(self, room_id, stroke):
        self.ws.send(frame("SEND", {"destination": f"/app/rooms/{room_id}/stroke",
                                    "content-type": "application/json"}, json.dumps(stroke)))

    def close(self):
        try:
            self.ws.send(frame("DISCONNECT"))
            self.ws.close()
        except Exception:
            pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default=DEFAULT_BASE)
    ap.add_argument("--owner", default="seed_yuna")
    ap.add_argument("--member", default="seed_dohyun")
    ap.add_argument("--invitee", default="seed_sora", help="방 번호를 찾을 초대 알림을 가진 계정")
    ap.add_argument("--outsider", default="seed_reader1")
    ap.add_argument("--password", default="password123")
    ap.add_argument("--room-id", type=int)
    args = ap.parse_args()
    base = args.base.rstrip("/")
    print(f"대상: {base}  ({ws_url(base)})\n")

    # 1. 핸드셰이크
    try:
        status_line = raw_handshake_status(base)
    except OSError as e:
        status_line = f"연결 실패: {e}"
    check("WebSocket 핸드셰이크 101 Switching Protocols", " 101" in status_line, status_line)

    # 2. 로그인 (로그인 요청만 허용)
    accounts = {}
    for role in ("owner", "member", "invitee", "outsider"):
        login_id = getattr(args, role)
        result = login(base, login_id, args.password)
        check(f"{role} 로그인 ({login_id})", result is not None)
        accounts[role] = result
    if not all(accounts[r] for r in ("owner", "member", "outsider")):
        return finish()

    room_id = args.room_id
    if room_id is None and accounts["invitee"]:
        room_id = find_seed_room(base, accounts["owner"][0], accounts["member"][1], accounts["invitee"][0])
    if not check("시드 방 확보 (GET만 사용)", room_id is not None, f"roomId={room_id}"):
        return finish()

    status, _ = http("GET", base, f"/api/rooms/{room_id}", accounts["outsider"][0])
    check("비멤버 계정이 실제로 그 방의 멤버가 아님 (GET 403)", status == 403, f"HTTP {status}")

    # 3. 같은 방 두 명: owner가 보내고 member가 받는다
    owner = member = None
    try:
        owner = Stomp(base, accounts["owner"][0])
        member = Stomp(base, accounts["member"][0])
        check("owner STOMP CONNECT", owner.connect_command == "CONNECTED", owner.connect_command)
        check("member STOMP CONNECT", member.connect_command == "CONNECTED", member.connect_command)

        member.subscribe(room_id)
        command, headers, _ = member.next_frame(1.5)   # 거부면 여기서 ERROR가 온다
        check("member 구독 수락", command is None, command or "")

        stroke = {"senderId": 0, "tool": "pen", "color": "#123456", "size": 3, "opacity": 1,
                  "points": [[1, 2], [3, 4]]}
        owner.send_stroke(room_id, stroke)
        command, headers, body = member.next_frame(5)
        received = json.loads(body) if command == "MESSAGE" else {}
        check("owner가 보낸 획을 member가 수신", command == "MESSAGE" and received.get("points") == [[1, 2], [3, 4]],
              f"{command} {body[:120]}")
        check("수신한 senderId가 owner로 교정됨 (보낸 값 0 무시)", received.get("senderId") == accounts["owner"][1],
              f"senderId={received.get('senderId')}")
    finally:
        for client in (owner, member):
            if client:
                client.close()

    # 4. 비멤버 구독 거부
    outsider = None
    try:
        outsider = Stomp(base, accounts["outsider"][0])
        outsider.subscribe(room_id)
        command, headers, _ = outsider.next_frame(5)
        check("비멤버 구독 → 거부(ERROR)", command in ("ERROR", "CLOSED"),
              f"{command} {headers.get('message', '')}")
    finally:
        if outsider:
            outsider.close()

    # 5. 토큰 없는 연결 거부
    anonymous = Stomp(base, None)
    check("토큰 없는 CONNECT → 거부", anonymous.connect_command in ("ERROR", "CLOSED"), anonymous.connect_command)
    anonymous.close()

    return finish()


def finish():
    passed = sum(1 for _, ok, _ in RESULTS if ok)
    print(f"\n결과: {passed} PASS / {len(RESULTS) - passed} FAIL")
    return 0 if passed == len(RESULTS) else 1


if __name__ == "__main__":
    sys.exit(main())
