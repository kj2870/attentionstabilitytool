import bell from "../assets/sounds/bell.mp3";
import introAmbient from "../assets/sounds/intro-ambient.mp3";
import fireAmbience from "../assets/sounds/fire-ambience.mp3";
import type { SessionPhase } from "./sessionScript";
import type { SessionSettings } from "./sessionSettings";

// Meditative volume levels (tuned to sit gently under the experience).
const INTRO_VOLUME = 0.3; // settling music before the diya gaze
const FIRE_VOLUME = 0.2; // fire crackle during the diya gaze through the end

// Session audio:
//   - one gong at the start, one at the end
//   - a soft music bed from the start until the diya gaze phase
//   - a fire-crackle bed from the diya gaze phase through the end
//   - a transition tone each time the eyes close / open
//
// Phones, iPhones above all, add two rules: a page can't set an audio element's
// volume, and sound may only be started by a tap. So levels go through Web Audio
// gain, and unlock() readies every sound inside the tap on Begin. Without it the
// tone that ends an eyes-closed rest would never be heard.
export class SessionAudioController {
  private bellAudio: HTMLAudioElement | null = null;
  private introBed: HTMLAudioElement | null = null;
  private fireBed: HTMLAudioElement | null = null;
  private audioContext: AudioContext | null = null;
  private activeBellFade: number | null = null;
  private activeBed: "intro" | "fire" | null = null;
  private fadeIntervals = new Map<HTMLAudioElement, number>();
  // The gong is decoded once and played from memory. An <audio> element left idle
  // for ten minutes can be put to sleep by a phone and miss the closing gong.
  private gong: AudioBuffer | null = null;
  private gongEndsAt = 0;
  private gains = new Map<HTMLAudioElement, GainNode>();
  private levels = new Map<HTMLAudioElement, number>();

  async preload() {
    this.bellAudio = new Audio(bell);
    this.bellAudio.preload = "auto";
    this.setLevel(this.bellAudio, 0.5);

    this.introBed = new Audio(introAmbient);
    this.introBed.loop = true;
    this.introBed.preload = "auto";
    this.setLevel(this.introBed, 0);

    this.fireBed = new Audio(fireAmbience);
    this.fireBed.loop = true;
    this.fireBed.preload = "auto";
    this.setLevel(this.fireBed, 0);
  }

  private ensureContext() {
    if (this.audioContext) return this.audioContext;
    const Ctx =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    this.audioContext = new Ctx();
    return this.audioContext;
  }

  private resumeContext = () => {
    // A phone call or a trip to another app can suspend sound.
    if (document.hidden || !this.audioContext || this.audioContext.state === "running") return;
    void this.audioContext.resume().catch(() => {});
  };

  private level(audio: HTMLAudioElement) {
    return this.levels.get(audio) ?? 0;
  }

  private setLevel(audio: HTMLAudioElement, value: number) {
    const v = Math.min(1, Math.max(0, value));
    this.levels.set(audio, v);
    const gain = this.gains.get(audio);
    if (gain) gain.gain.value = v;
    else audio.volume = v;
  }

  /** Must be called directly from a tap or click, before anything is awaited. */
  unlock() {
    const elements = [this.bellAudio, this.introBed, this.fireBed].filter((a) => a !== null);
    try {
      // Play through the ringer switch, as a music app would (iOS 17+).
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = "playback";

      const context = this.ensureContext();
      if (context) {
        this.resumeContext();
        for (const audio of elements) {
          if (this.gains.has(audio)) continue;
          const gain = context.createGain();
          gain.gain.value = this.level(audio);
          context.createMediaElementSource(audio).connect(gain).connect(context.destination);
          this.gains.set(audio, gain);
          audio.volume = 1;
        }
      }
    } catch (error) {
      console.error("Web Audio unavailable; using plain playback:", error);
    }
    void this.loadGong();
    // Starting each element once within the tap allows it to be started again
    // later. Beds are at zero here, so nothing is heard.
    for (const audio of [this.introBed, this.fireBed]) {
      if (!audio || !audio.paused) continue;
      audio.play().then(() => {
        if (this.level(audio) === 0 && !this.fadeIntervals.has(audio) && this.bedFor(audio) !== this.activeBed) audio.pause();
      }).catch(() => {});
    }
    document.addEventListener("visibilitychange", this.resumeContext);
  }

  private async loadGong() {
    if (this.gong || !this.audioContext) return;
    try {
      const data = await (await fetch(bell)).arrayBuffer();
      this.gong = (await this.audioContext?.decodeAudioData(data)) ?? null;
    } catch {
      // The <audio> element is still there to fall back on.
    }
  }

  /** Plays the gong from memory. False if this browser can't right now. */
  private async strikeFromMemory(seconds: number) {
    const context = this.audioContext;
    if (!context || !this.gong) return false;
    if (context.state !== "running") {
      // resume() can hang on some phones, so don't wait on it for long.
      await Promise.race([
        context.resume().catch(() => {}),
        new Promise((done) => window.setTimeout(done, 400)),
      ]);
    }
    if ((context.state as string) !== "running") return false;

    const now = context.currentTime;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = this.gong;
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.linearRampToValueAtTime(0, now + seconds);
    source.connect(gain).connect(context.destination);
    source.start(now);
    source.stop(now + seconds);
    this.gongEndsAt = Date.now() + seconds * 1000;
    return true;
  }

  private bedFor(audio: HTMLAudioElement) {
    return audio === this.introBed ? "intro" : "fire";
  }

  // Smoothly ramps an element's volume; optionally pauses when it reaches zero.
  private fade(
    audio: HTMLAudioElement,
    target: number,
    ms: number,
    pauseAtZero = false
  ) {
    const existing = this.fadeIntervals.get(audio);
    if (existing) {
      window.clearInterval(existing);
      this.fadeIntervals.delete(audio);
    }

    const steps = Math.max(1, Math.round(ms / 50));
    const start = this.level(audio);
    let i = 0;

    const id = window.setInterval(() => {
      i += 1;
      this.setLevel(audio, start + (target - start) * (i / steps));

      if (i >= steps) {
        window.clearInterval(id);
        this.fadeIntervals.delete(audio);
        this.setLevel(audio, target);
        if (pauseAtZero && target <= 0) audio.pause();
      }
    }, 50);

    this.fadeIntervals.set(audio, id);
  }

  // Strikes the gong and lets it ring out with a long natural fade.
  private async playBellWithFade(settings: SessionSettings) {
    if (!settings.soundEnabled || !this.bellAudio) return;

    if (this.activeBellFade) {
      window.clearInterval(this.activeBellFade);
      this.activeBellFade = null;
    }

    this.bellAudio.pause();
    this.bellAudio.currentTime = 0;
    this.setLevel(this.bellAudio, 0.5);

    try {
      await this.bellAudio.play();
    } catch {
      return;
    }

    const fadeDurationMs = 5000;
    const tickMs = 100;
    const totalSteps = fadeDurationMs / tickMs;
    let step = 0;

    this.activeBellFade = window.setInterval(() => {
      if (!this.bellAudio) return;

      step += 1;
      const nextVolume = Math.max(0, 0.5 * (1 - step / totalSteps));
      this.setLevel(this.bellAudio, nextVolume);

      if (step >= totalSteps) {
        if (this.activeBellFade) {
          window.clearInterval(this.activeBellFade);
          this.activeBellFade = null;
        }

        this.bellAudio.pause();
        this.bellAudio.currentTime = 0;
        this.setLevel(this.bellAudio, 0.5);
      }
    }, tickMs);
  }

  // Soft synthesized tone used for the eyes-open / eyes-close transitions.
  private async playToneCluster(
    settings: SessionSettings,
    config: {
      freqs: number[];
      durationSec: number;
      peakGain: number;
      attackSec: number;
      releaseSec: number;
      type?: OscillatorType;
    }
  ) {
    if (!settings.soundEnabled) return;

    const context = this.ensureContext();
    if (!context) return;
    this.resumeContext();

    const now = context.currentTime;
    const master = context.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(config.peakGain, now + config.attackSec);
    master.gain.exponentialRampToValueAtTime(
      0.0001,
      now + config.durationSec + config.releaseSec
    );
    master.connect(context.destination);

    config.freqs.forEach((freq, index) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = config.type ?? "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(index === 0 ? 1 : 0.4, now);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + index * 0.03);
      osc.stop(now + config.durationSec + config.releaseSec);
    });
  }

  // --- Public cues -----------------------------------------------------------

  // Gong that opens the session.
  async playStartGong(settings: SessionSettings) {
    await this.playBellWithFade(settings); // starting the element here also unlocks it
  }

  // Gong that closes the session.
  async playEndGong(settings: SessionSettings) {
    if (!settings.soundEnabled) return;
    if (await this.strikeFromMemory(9)) return;
    await this.playBellWithFade(settings);
  }

  // Eyes closing: a clear descending tone — go inward, soften. Loud enough to
  // read clearly over the fire-crackle bed.
  async playEyesCloseTransition(settings: SessionSettings) {
    await this.playToneCluster(settings, {
      freqs: [659, 523, 392],
      durationSec: 0.55,
      peakGain: 0.09,
      attackSec: 0.05,
      releaseSec: 0.95,
      type: "triangle",
    });
  }

  // Eyes opening: a gentle rising tone — return to the flame.
  async playEyesOpenTransition(settings: SessionSettings) {
    await this.playToneCluster(settings, {
      freqs: [523, 659, 784],
      durationSec: 0.45,
      peakGain: 0.07,
      attackSec: 0.05,
      releaseSec: 0.8,
      type: "sine",
    });
  }

  // --- Ambient beds ----------------------------------------------------------

  // Symmetric crossfade duration — matches the diya's 2.4s bloom-in on the
  // biggest ambience change of the session (Breath → Gaze). Equal-power in
  // both directions so there's no audible silence dip between beds.
  private static readonly BED_CROSSFADE_MS = 2000;

  private async startIntroBed(settings: SessionSettings) {
    if (!settings.soundEnabled || !this.introBed) return;
    if (this.activeBed === "intro" && !this.introBed.paused) return;

    this.activeBed = "intro";
    if (this.fireBed && !this.fireBed.paused) {
      this.fade(this.fireBed, 0, SessionAudioController.BED_CROSSFADE_MS, true);
    }

    try {
      await this.introBed.play();
    } catch {
      return;
    }
    this.fade(this.introBed, INTRO_VOLUME, SessionAudioController.BED_CROSSFADE_MS);
  }

  private async startFireBed(settings: SessionSettings) {
    if (!settings.soundEnabled || !this.fireBed) return;
    if (this.activeBed === "fire" && !this.fireBed.paused) return;

    this.activeBed = "fire";
    if (this.introBed && !this.introBed.paused) {
      this.fade(this.introBed, 0, SessionAudioController.BED_CROSSFADE_MS, true);
    }

    try {
      await this.fireBed.play();
    } catch {
      return;
    }
    this.fade(this.fireBed, FIRE_VOLUME, SessionAudioController.BED_CROSSFADE_MS);
  }

  private pauseBeds() {
    [this.introBed, this.fireBed].forEach((audio) => {
      if (!audio) return;
      const existing = this.fadeIntervals.get(audio);
      if (existing) {
        window.clearInterval(existing);
        this.fadeIntervals.delete(audio);
      }
      if (!audio.paused) audio.pause();
    });
  }

  // Gracefully fades out whichever bed is playing — used when the session ends.
  fadeOutAmbient(ms = 4000) {
    if (this.introBed && !this.introBed.paused) this.fade(this.introBed, 0, ms, true);
    if (this.fireBed && !this.fireBed.paused) this.fade(this.fireBed, 0, ms, true);
    this.activeBed = null;
  }

  // ---------------------------------------------------------------------------
  // Phase-driven cues. Start/end gongs are fired directly by the page; this
  // manages the ambient beds and the eyes-open / eyes-close transitions.
  // ---------------------------------------------------------------------------
  async syncPhase(params: {
    phase: SessionPhase | undefined;
    previousPhaseId?: string;
    isRunning: boolean;
    isPaused: boolean;
    settings: SessionSettings;
  }) {
    const { phase, previousPhaseId, isRunning, isPaused, settings } = params;

    if (!phase) return;

    // Paused: hold the beds in place (resume picks up where it left off).
    if (isPaused) {
      this.pauseBeds();
      return;
    }

    this.resumeContext();

    // Not running: either pre-session or ended. Ending fades out via
    // fadeOutAmbient(); pre-session has nothing playing.
    if (!isRunning) return;

    // Fire the transition tone FIRST on any phase boundary — users key their
    // eye-close/eye-open action to the tone, and any lag against the visual
    // reads as unglued. The bed switch below is intentionally non-awaited so
    // its play() latency doesn't push the tone late.
    const isPhaseChange = previousPhaseId !== phase.id;

    if (isPhaseChange) {
      if (previousPhaseId?.startsWith("gaze-") && phase.visualMode === "eyesClosed") {
        void this.playEyesCloseTransition(settings);
      } else if (
        previousPhaseId?.startsWith("eyes-closed-") &&
        phase.visualMode === "gaze"
      ) {
        void this.playEyesOpenTransition(settings);
      }
    }

    // Fire crackle covers the diya gaze and the short eyes-closed holds; the
    // intro music bed covers everything before it. Open awareness (integrate)
    // is deliberately silent — the fire dissolves away over the same 2.4s the
    // diya fades out, so the flame and the crackle disappear together.
    const isFirePhase =
      phase.visualMode === "gaze" || phase.visualMode === "eyesClosed";

    if (phase.visualMode === "integrate") {
      // Silent, but still playing: a page with no sound at all for a minute is
      // one a phone may put to sleep, and the closing gong with it.
      if (this.fireBed) this.fade(this.fireBed, 0, 2400);
      if (this.fireBed?.paused) void this.fireBed.play().catch(() => {});
      if (this.introBed && !this.introBed.paused) this.fade(this.introBed, 0, 2400, true);
    } else if (isFirePhase) {
      void this.startFireBed(settings);
    } else {
      void this.startIntroBed(settings);
    }

    // Transition tones already fired above (before the bed switch) so users
    // don't hear the tone lag behind bed play() latency. Nothing else to do.
  }

  async reset() {
    if (this.activeBellFade) {
      window.clearInterval(this.activeBellFade);
      this.activeBellFade = null;
    }

    this.fadeIntervals.forEach((id) => window.clearInterval(id));
    this.fadeIntervals.clear();

    if (this.bellAudio) {
      this.bellAudio.pause();
      this.bellAudio.currentTime = 0;
      this.setLevel(this.bellAudio, 0.5);
    }

    [this.introBed, this.fireBed].forEach((audio) => {
      if (!audio) return;
      audio.pause();
      audio.currentTime = 0;
      this.setLevel(audio, 0);
    });
    this.activeBed = null;
  }

  async cleanup() {
    void this.reset();

    document.removeEventListener("visibilitychange", this.resumeContext);
    const context = this.audioContext;
    this.audioContext = null;
    this.gains.clear();
    this.levels.clear();
    this.gong = null;
    if (!context || context.state === "closed") return;
    // Leaving while the closing gong rings shouldn't cut it off.
    const ringing = this.gongEndsAt - Date.now();
    if (ringing > 0) window.setTimeout(() => void context.close(), ringing);
    else await context.close();
  }
}
