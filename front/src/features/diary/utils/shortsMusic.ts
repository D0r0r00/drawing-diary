// ========================================
// 쇼츠 배경 음악 — 그림 색채(명도·채도)에 맞춰 WebAudio로 즉석 작곡
// - Pleasure 지수가 높으면(밝은 그림) 장조·빠른 템포·맑은 음색
// - 낮으면(차분한 그림) 단조·느린 템포·부드러운 음색
// - 채도가 높을수록 멜로디 음이 촘촘해짐
// 외부 음원 파일 없이 만들어서 저작권 걱정이 없음
// ========================================

export interface MusicMood {
  brightness: number; // 0~100
  saturation: number; // 0~100
}

export interface BgmHandle {
  stream: MediaStream;
  start: () => void;
  stop: () => void;
}

const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// 같은 그림이면 같은 곡이 나오도록 간단한 시드 난수
function seeded(seed: number) {
  let x = Math.floor(seed * 9973) % 2147483647 || 1;
  return () => {
    x = (x * 48271) % 2147483647;
    return x / 2147483647;
  };
}

export function createBgm(mood: MusicMood, durationSec: number): BgmHandle {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AudioCtx();
  const out = ctx.createMediaStreamDestination();

  const pleasure = 0.69 * mood.brightness + 0.22 * mood.saturation; // 0~91
  const bright = pleasure >= 60;

  // 조성: 밝으면 C장조(C-G-Am-F), 차분하면 A단조(Am-F-C-G)
  const root = bright ? 60 : 57; // C4 / A3
  const scale = bright
    ? [0, 2, 4, 7, 9, 12, 14, 16]
    : [0, 3, 5, 7, 10, 12, 15, 17]; // 펜타토닉 위주
  const progression = bright
    ? [
        [0, 4, 7],
        [7, 11, 14],
        [9, 12, 16],
        [5, 9, 12],
      ]
    : [
        [0, 3, 7],
        [-4, 0, 3],
        [3, 7, 10],
        [-2, 2, 5],
      ];

  const bpm = bright ? 104 : 78;
  const beat = 60 / bpm;
  const barLen = beat * 4;
  const density = mood.saturation >= 45 ? 2 : 1; // 한 박에 멜로디 음 개수

  const master = ctx.createGain();
  master.gain.value = 0;
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = bright ? 5200 : 2600;
  master.connect(lowpass).connect(out);

  const rand = seeded(pleasure + mood.saturation / 7 + 1);

  const note = (
    t: number,
    midi: number,
    len: number,
    type: OscillatorType,
    vol: number,
    attack = 0.01,
  ) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = midiToHz(midi);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + len + 0.05);
  };

  let started = false;

  const start = () => {
    if (started) return;
    started = true;
    void ctx.resume();

    const t0 = ctx.currentTime + 0.05;
    const end = t0 + durationSec;

    // 페이드 인/아웃
    master.gain.setValueAtTime(0, t0);
    master.gain.linearRampToValueAtTime(2.4, t0 + 0.8);
    master.gain.setValueAtTime(2.4, end - 1.8);
    master.gain.linearRampToValueAtTime(0, end - 0.1);

    for (let bar = 0; t0 + bar * barLen < end; bar++) {
      const tb = t0 + bar * barLen;
      const chord = progression[bar % progression.length];

      // 패드(화음): 마디 내내 은은하게
      chord.forEach((iv) =>
        note(tb, root + iv, barLen * 0.98, "triangle", 0.045, 0.25),
      );
      // 베이스: 1, 3박
      note(tb, root - 12 + chord[0], beat * 1.8, "sine", 0.12, 0.02);
      note(tb + beat * 2, root - 12 + chord[0], beat * 1.8, "sine", 0.1, 0.02);

      // 멜로디: 화음 근처 음계에서 고르기
      const steps = 4 * density;
      for (let s = 0; s < steps; s++) {
        if (rand() < (bright ? 0.25 : 0.4)) continue; // 쉼표
        const t = tb + (s * beat) / density;
        if (t > end - 1) break;
        const deg = scale[Math.floor(rand() * scale.length)];
        note(
          t,
          root + 12 + deg,
          (beat / density) * 1.6,
          bright ? "square" : "sine",
          bright ? 0.035 : 0.07,
        );
      }
    }
  };

  const stop = () => {
    void ctx.close();
  };

  return { stream: out.stream, start, stop };
}
