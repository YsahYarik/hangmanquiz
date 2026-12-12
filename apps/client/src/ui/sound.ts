import { Platform } from 'react-native';

let ctx: AudioContext | null = null;

/**
 * Rövid, csilingelő figyelmeztető hang (két csengő hangjegy).
 * Weben a Web Audio API szintetizálja, hangfájl nélkül. Natívon egyelőre néma.
 */
export function chime(): void {
  if (Platform.OS !== 'web') return;
  try {
    const AC = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext });
    const Ctor = AC.AudioContext ?? AC.webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    if (ctx.state === 'suspended') void ctx.resume();
    const start = ctx.currentTime;
    [1318.5, 1975.5].forEach((freq, i) => {
      const t = start + i * 0.18;
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.65);
    });
  } catch {
    // A hang nem kötelező: ha a böngésző nem engedi, csendben kihagyjuk.
  }
}
