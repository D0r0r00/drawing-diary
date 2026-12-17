import { Client } from "@stomp/stompjs";
import type { IMessage } from "@stomp/stompjs";
import Konva from "konva";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import SockJS from "sockjs-client";

import { refreshAccessToken } from "../../../api/client";
import { API_BASE_URL } from "../../../api/config";
import { getRoomCanvas } from "../../../api/room";
import { useAuthStore } from "../../auth/store/authStore";
import { computeFill } from "./useBucket";
import { onLocalStroke } from "../realtime/strokeBus";
import { fromMessage, toMessage } from "../realtime/strokeMessage";
import type { StrokeMessage } from "../realtime/strokeMessage";
import { useCanvasStore } from "../store/canvasStore";
import type { Stroke } from "../types/stroke";

// ========================================
// 실시간 협업
// STOMP over SockJS로 내가 다 그린 획을 /app/rooms/{roomId}/stroke 로 보내고 /topic/rooms/{roomId} 로 들어오는 다른 멤버의 획을 그림
// 서버는 중계만 하므로 저장은 기존처럼 임시 저장(PUT /canvas)이 맡음
// ========================================

export type RealtimeStatus =
  | "connecting" // 연결 중
  | "syncing" // 연결됨, 기존 그림 불러오는 중
  | "live" // 실시간 동기화 중
  | "reconnecting" // 끊겨서 다시 연결 중
  | "forbidden" // 방 멤버가 아님 → 재연결 안 함
  | "unauthorized"; // 로그인 필요

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export default function useRealtime(
  roomId: number,
  stageRef: RefObject<Konva.Stage | null>,
  enabled = true,
) {
  const [status, setStatus] = useState<RealtimeStatus>("connecting");
  const [lastSender, setLastSender] = useState<number | null>(null);
  const clientRef = useRef<Client | null>(null);

  useEffect(() => {
    if (!enabled || !roomId || Number.isNaN(roomId)) return;

    const myUserId = useAuthStore.getState().userId;
    const destination = `/app/rooms/${roomId}/stroke`;

    let live = false;
    let buffer: StrokeMessage[] = [];
    let disposed = false;
    let rejected = false; // 서버가 거부(FORBIDDEN 등) → 더 진행하지 않음
    let hasConnectedOnce = false;

    // 받은 획은 순서대로 하나씩 적용 (채우기는 앞선 획이 화면에 그려진 뒤 계산해야 함)
    let queue = Promise.resolve();

    const applyRemote = (message: StrokeMessage) => {
      queue = queue.then(async () => {
        if (disposed) return;
        const store = useCanvasStore.getState();

        if (message.tool === "bucket") {
          const stage = stageRef.current;
          const seed = message.points?.[0];
          if (!stage || !seed) return;

          // 앞서 추가된 획이 캔버스에 반영되도록 두 프레임 기다림
          await nextFrame();
          await nextFrame();

          const result = computeFill(
            stage,
            seed[0],
            seed[1],
            message.color,
            Math.round((message.opacity ?? 1) * 100),
          );
          if (!result) return;

          const stroke: Stroke = {
            id: crypto.randomUUID(),
            layerId: "",
            authorId: String(message.senderId ?? "remote"),
            points: [],
            color: message.color,
            strokeWidth: 0,
            opacity: 100,
            tool: "bucket",
            fill: {
              ...result,
              seedOpacity: Math.round((message.opacity ?? 1) * 100),
            },
            remote: true,
          };
          store.addRemoteStroke(stroke);
          return;
        }

        const stroke = fromMessage(message);
        if (stroke) store.addRemoteStroke(stroke);
      });
    };

    const client = new Client({
      webSocketFactory: () => new SockJS(`${API_BASE_URL}/ws`),
      connectHeaders: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken ?? ""}`,
      },
      reconnectDelay: 3000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      debug: () => {},

      // 재연결 때마다 최신 accessToken을 실어 보냄
      beforeConnect: async () => {
        client.connectHeaders = {
          Authorization: `Bearer ${useAuthStore.getState().accessToken ?? ""}`,
        };
      },

      onConnect: async () => {
        setStatus("syncing");
        live = false;
        buffer = [];

        // (1) 구독을 먼저
        client.subscribe(`/topic/rooms/${roomId}`, (frame: IMessage) => {
          let message: StrokeMessage;
          try {
            message = JSON.parse(frame.body);
          } catch {
            return;
          }

          // 내가 보낸 획의 되울림은 무시
          if (myUserId !== null && message.senderId === myUserId) return;

          setLastSender(message.senderId ?? null);

          // (2) 기존 그림을 불러오는 동안은 쌓아 두고, (5) 그 뒤로는 바로 그림
          if (live) applyRemote(message);
          else buffer.push(message);
        });

        // 재연결이면 이전에 받은 다른 멤버의 획을 지우고 저장본부터 다시
        // (내가 그린 획은 지우지 않음 — 아직 저장 안 한 내 작업이 사라지지 않게)
        if (hasConnectedOnce) {
          useCanvasStore.getState().clearRemoteStrokes();
        }
        hasConnectedOnce = true;

        // (3) 기존 그림 받아 그리기
        try {
          const data = await getRoomCanvas(roomId);
          if (disposed || rejected) return;
          if (data?.canvasData) {
            useCanvasStore.getState().setCanvasImageData(data.canvasData);
          }
        } catch (error) {
          console.error("실시간: 기존 그림 불러오기 실패", error);
        }

        // 기존 그림을 불러오는 사이 거부됐거나 끊겼으면 여기서 멈춤
        if (rejected || !client.connected) return;

        // (4) 쌓아 둔 획을 받은 순서대로
        buffer.forEach(applyRemote);
        buffer = [];

        // (5) 이제부터는 즉시
        live = true;
        setStatus("live");
      },

      onWebSocketClose: () => {
        if (disposed) return;
        setStatus((prev) =>
          prev === "forbidden" || prev === "unauthorized"
            ? prev
            : "reconnecting",
        );
      },

      // 서버가 거부하면 ERROR 프레임 후 연결을 끊음
      onStompError: async (frame) => {
        const reason = frame.headers.message;

        if (reason === "TOKEN_EXPIRED") {
          // 토큰 재발급 후 재연결 (beforeConnect가 새 토큰을 실음)
          const token = await refreshAccessToken();
          if (!token) {
            rejected = true;
            setStatus("unauthorized");
            void client.deactivate();
          }
          return;
        }

        rejected = true;

        if (reason === "FORBIDDEN") {
          setStatus("forbidden");
        } else {
          setStatus("unauthorized"); // TOKEN_MISSING, TOKEN_INVALID 등
        }

        // 같은 이유로 무한 재연결하지 않도록 멈춤
        void client.deactivate();
      },
    });

    clientRef.current = client;
    client.activate();

    // 내가 다 그린 획 → 서버로
    const unsubscribe = onLocalStroke((stroke) => {
      if (!client.connected) return; // 끊긴 동안 그린 획은 임시 저장본으로 공유됨
      const message = toMessage(stroke);
      if (!message) return;

      client.publish({ destination, body: JSON.stringify(message) });
    });

    return () => {
      disposed = true;
      unsubscribe();
      void client.deactivate();
      clientRef.current = null;
    };
  }, [roomId, enabled, stageRef]);

  return { status, lastSender };
}
