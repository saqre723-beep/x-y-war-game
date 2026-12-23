import { Music, type TrackName } from "./music";

export type SfxName =
  | "pistol" | "smg" | "shotgun" | "plasma" | "cryo" | "flame" | "saw" | "chain"
  | "rocket" | "katana" | "rail" | "railCharge" | "blackhole" | "explosion"
  | "bigExplosion" | "hit" | "crit" | "block" | "kill" | "hurt" | "pickup"
  | "weapon" | "legendary" | "upgrade" | "alarm" | "dash" | "overdrive" | "drone"
  | "phase" | "freeze" | "overheat" | "switch" | "select" | "laser" | "enemyShot"
  | "teleport" | "waveClear" | "gameOver" | "empty" | "fuse" | "shieldBreak"
  | "burst" | "revolver" | "grenade" | "needler" | "swarm" | "prism" | "vulcan" | "meteor"
  | "shockwave" | "barrier" | "blink" | "victory"
  | "rivalIn" | "rivalDown" | "rivalPistol" | "rivalGatling" | "rivalWhip" | "sanjiKick"
  | "skywalk" | "diable" | "onigiri" | "phoenix" | "tatsumaki" | "room" | "shambles"
  | "takt" | "gamma" | "elthor" | "enelBlink" | "vari" | "raigo" | "kurouzu" | "absorb" | "quake"
  | "kiblast" | "kibarrage" | "beamCharge" | "galickCharge" | "beamImpact";

const THROTTLE: Partial<Record<SfxName, number>> = {
  flame: 0.07, hit: 0.045, drone: 0.08, smg: 0.05, block: 0.06, kill: 0.04,
  explosion: 0.05, enemyShot: 0.05, crit: 0.05, laser: 0.1, prism: 0.09, vulcan: 0.05, needler: 0.06, kiblast: 0.055, kibarrage: 0.045,
  rivalPistol: 0.09, rivalGatling: 0.07, rivalWhip: 0.1, sanjiKick: 0.09, skywalk: 0.1, diable: 0.12, onigiri: 0.1,
  phoenix: 0.12, tatsumaki: 0.14, room: 0.2, shambles: 0.12, takt: 0.1, gamma: 0.11, elthor: 0.2, enelBlink: 0.14,
  vari: 0.14, raigo: 0.2, kurouzu: 0.2, absorb: 0.16, quake: 0.3,
};

/** The end of a tap is what counts as a gesture on phones; pointerdown and touchstart do not. */
const GESTURES = ["pointerup", "touchend", "mousedown", "click", "keydown"] as const;
const VOLUME = 0.55;

export interface Mix {
  music: boolean;
  musicVolume: number;
  sfx: boolean;
  sfxVolume: number;
}

export class Sfx {
  /** False while quick-muted. The music and effects switches live in `mix` and are not affected. */
  enabled: boolean;
  private mix: Mix = { music: true, musicVolume: 0.5, sfx: true, sfxVolume: 0.8 };
  private effects: GainNode | null = null;
  private band: GainNode | null = null;
  private music = new Music();
  private ducked = false;
  private beam: { kind: "kamehameha" | "galick"; osc: OscillatorNode; osc2: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private last = new Map<SfxName, number>();
  private waiting: { name: SfxName; at: number } | null = null;

  constructor(enabled: boolean) {
    this.enabled = enabled;
    // Listening on window in the capture phase means the very first tap unlocks sound, wherever it
    // lands. The listeners stay: phones re-lock audio after calls and app switches.
    for (const type of GESTURES) window.addEventListener(type, this.unlock, { capture: true, passive: true });
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  /** Creates or resumes the audio context. Free to call often: it returns at once when running. */
  unlock = () => {
    if (!this.enabled || document.hidden || this.ctx?.state === "running") return;
    // Creating a context before any gesture only earns a browser warning and a blocked context.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    try {
      const ctx = this.ctx ?? this.createContext();
      if (!ctx) return;
      // iOS opens the speaker only once a sound has been started inside the gesture itself.
      const silence = ctx.createBufferSource();
      silence.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      silence.connect(ctx.destination);
      silence.start();
      ctx.resume().then(this.playWaiting, () => undefined);
    } catch {
      this.ctx = null;
    }
  };

  setEnabled(value: boolean) {
    this.enabled = value;
    if (!value) this.stopBeam();
    if (this.master) this.master.gain.value = value ? VOLUME : 0;
    if (value) this.unlock();
  }

  beamCharge(kind: "kamehameha" | "galick") {
    if (!this.enabled || !this.mix.sfx || document.hidden) return;
    if (kind === "kamehameha") {
      this.tone(180, 0.4, "sawtooth", 0.07, 1500);
      this.tone(90, 0.4, "sine", 0.06, 720);
      this.hiss(0.4, 0.05, 1200, 6000);
    } else {
      this.tone(120, 0.45, "sawtooth", 0.08, 1100);
      this.tone(60, 0.45, "square", 0.05, 520);
      this.hiss(0.45, 0.06, 600, 4500);
    }
  }

  /** A sustained roar for the length of a beam. Stops itself when the engine ends the cast. */
  startBeam(kind: "kamehameha" | "galick") {
    if (!this.enabled || !this.mix.sfx || document.hidden || this.ctx?.state !== "running" || !this.effects) return;
    if (this.beam?.kind === kind) return;
    this.stopBeam();
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = kind === "galick" ? 52 : 72;
    osc2.type = "sine";
    osc2.frequency.value = kind === "galick" ? 104 : 144;
    lfo.type = "square";
    lfo.frequency.value = 22;
    lfoGain.gain.value = 9;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.075, t + 0.08);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.effects);
    osc.start(t);
    osc2.start(t);
    lfo.start(t);
    this.beam = { kind, osc, osc2, lfo, gain };
  }

  stopBeam() {
    const beam = this.beam;
    if (!beam || !this.ctx) return;
    this.beam = null;
    try {
      const t = this.ctx.currentTime;
      beam.gain.gain.cancelScheduledValues(t);
      beam.gain.gain.setValueAtTime(Math.max(0.0001, beam.gain.gain.value), t);
      beam.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      beam.osc.stop(t + 0.12);
      beam.osc2.stop(t + 0.12);
      beam.lfo.stop(t + 0.12);
    } catch {
      /* Already stopped. */
    }
  }

  beamImpact(kind: "kamehameha" | "galick") {
    if (!this.enabled || !this.mix.sfx || document.hidden) return;
    this.play("beamImpact");
    if (kind === "galick") this.play("bigExplosion");
  }

  setMix(mix: Mix) {
    this.mix = mix;
    this.applyMix();
  }

  /** Called every frame; keeps the right track playing. Quieter while a menu covers the game. */
  tick(track: TrackName, key: number, ducked: boolean) {
    if (ducked !== this.ducked) {
      this.ducked = ducked;
      this.applyMix();
    }
    if (!this.enabled || !this.mix.music || this.ctx?.state !== "running" || !this.band || !this.noise) return;
    this.music.tick(this.ctx, this.band, this.noise, track, key);
  }

  private applyMix() {
    const { music, musicVolume, sfx, sfxVolume } = this.mix;
    if (this.effects) this.effects.gain.value = sfx ? sfxVolume * 1.25 : 0;
    if (this.band) this.band.gain.value = music ? musicVolume * (this.ducked ? 0.45 : 1) : 0;
  }

  close() {
    this.stopBeam();
    for (const type of GESTURES) window.removeEventListener(type, this.unlock, { capture: true });
    document.removeEventListener("visibilitychange", this.onVisibility);
    if (this.ctx) void this.ctx.close().catch(() => undefined);
    this.ctx = null;
  }

  private createContext() {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    this.master = ctx.createGain();
    this.master.gain.value = VOLUME;
    this.master.connect(ctx.destination);
    this.effects = ctx.createGain();
    this.effects.connect(this.master);
    this.band = ctx.createGain();
    this.band.connect(this.master);
    this.applyMix();
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.ctx = ctx;
    return ctx;
  }

  /** Nothing should ring out (or drain the battery) while the app is in the background. */
  private onVisibility = () => {
    if (document.hidden) void this.ctx?.suspend().catch(() => undefined);
    else void this.ctx?.resume().catch(() => undefined);
  };

  private playWaiting = () => {
    const sound = this.waiting;
    this.waiting = null;
    if (sound && this.ctx?.state === "running" && performance.now() - sound.at < 500) this.play(sound.name);
  };

  private tone(f: number, dur: number, type: OscillatorType, vol: number, end?: number, delay = 0) {
    if (!this.ctx || !this.effects) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (end) o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.effects);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hiss(dur: number, vol: number, f1: number, f2: number, delay = 0) {
    if (!this.ctx || !this.effects || !this.noise) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(f1, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.effects);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private arp(notes: number[], step: number, type: OscillatorType, vol: number, dur = 0.1) {
    notes.forEach((n, i) => this.tone(n, dur, type, vol, undefined, i * step));
  }

  play(name: SfxName) {
    // Checking hidden matters: the click played by auto-pause would otherwise wake the suspended audio.
    if (!this.enabled || !this.mix.sfx || document.hidden) return;
    if (this.ctx?.state !== "running") {
      // Still unlocking: keep only the newest sound, so the first tap is heard without a backlog.
      this.waiting = { name, at: performance.now() };
      this.unlock();
      return;
    }
    const now = this.ctx.currentTime;
    const gap = THROTTLE[name] ?? 0.025;
    const prev = this.last.get(name) ?? -1;
    if (now - prev < gap) return;
    this.last.set(name, now);
    try {
      switch (name) {
        case "pistol": this.tone(880, 0.07, "square", 0.05, 220); break;
        case "smg": this.tone(640, 0.04, "square", 0.032, 170); break;
        case "shotgun": this.hiss(0.2, 0.28, 1800, 260); this.tone(140, 0.12, "sawtooth", 0.06, 55); break;
        case "plasma": this.tone(480, 0.13, "sawtooth", 0.04, 1100); this.tone(240, 0.12, "square", 0.02, 560); break;
        case "cryo": this.tone(1600, 0.08, "triangle", 0.045, 900); this.tone(2400, 0.05, "sine", 0.02, 1800); break;
        case "flame": this.hiss(0.1, 0.07, 900, 450); break;
        case "saw": this.tone(300, 0.15, "sawtooth", 0.035, 900); break;
        case "chain": this.hiss(0.12, 0.09, 4200, 1800); this.tone(1200, 0.1, "square", 0.03, 300); break;
        case "rocket": this.hiss(0.32, 0.12, 700, 200); this.tone(200, 0.25, "sawtooth", 0.05, 80); break;
        case "katana": this.hiss(0.1, 0.13, 6500, 1500); this.tone(1400, 0.07, "triangle", 0.03, 600); break;
        case "rail": this.tone(1800, 0.35, "sawtooth", 0.07, 100); this.hiss(0.25, 0.16, 3200, 400); break;
        case "railCharge": this.tone(200, 0.35, "square", 0.025, 1300); break;
        case "blackhole": this.tone(320, 0.5, "sine", 0.09, 55); this.tone(160, 0.5, "sawtooth", 0.03, 40); break;
        case "burst": for (let i = 0; i < 3; i++) this.tone(760, 0.05, "square", 0.036, 260, i * 0.035); break;
        case "revolver": this.hiss(0.16, 0.22, 2600, 300); this.tone(190, 0.14, "square", 0.07, 60); break;
        case "grenade": this.tone(240, 0.12, "triangle", 0.12, 90); this.hiss(0.08, 0.08, 900, 300); break;
        case "needler": this.tone(1900, 0.045, "triangle", 0.035, 1100); break;
        case "swarm": for (let i = 0; i < 3; i++) this.hiss(0.18, 0.07, 1800, 500, i * 0.05); this.tone(420, 0.2, "sawtooth", 0.03, 900); break;
        case "prism": this.tone(620, 0.11, "sawtooth", 0.022, 640); this.tone(1240, 0.11, "sine", 0.02, 1280); break;
        case "vulcan": this.hiss(0.05, 0.1, 2400, 700); this.tone(300, 0.04, "square", 0.03, 140); break;
        case "meteor": this.tone(1500, 0.55, "sawtooth", 0.03, 160); this.hiss(0.55, 0.06, 600, 2600); break;
        case "shockwave": this.hiss(0.5, 0.3, 2400, 90); this.tone(700, 0.4, "sine", 0.12, 60); break;
        case "barrier": this.tone(330, 0.3, "triangle", 0.07, 660); this.tone(495, 0.35, "triangle", 0.05, 990, 0.06); break;
        case "blink": this.tone(300, 0.1, "square", 0.035, 2200); this.hiss(0.12, 0.13, 7000, 1500, 0.05); break;
        case "victory": this.arp([523, 659, 784, 1046, 784, 1046, 1318, 1568], 0.1, "square", 0.05, 0.2); this.arp([262, 392, 523], 0.26, "triangle", 0.07, 0.5); break;
        case "kiblast": this.tone(1400, 0.07, "square", 0.045, 300); this.hiss(0.06, 0.05, 5000, 1600); break;
        case "kibarrage": this.tone(1050, 0.045, "square", 0.04, 420); this.hiss(0.04, 0.04, 5200, 1700); break;
        case "beamCharge": this.tone(180, 0.4, "sawtooth", 0.07, 1500); break;
        case "galickCharge": this.tone(120, 0.45, "sawtooth", 0.08, 1100); break;
        case "beamImpact": this.hiss(0.7, 0.34, 1800, 60); this.tone(110, 0.6, "sine", 0.14, 34); this.tone(700, 0.25, "sawtooth", 0.06, 80); break;
        case "explosion": this.hiss(0.45, 0.35, 1300, 80); this.tone(110, 0.35, "sine", 0.12, 40); break;
        case "bigExplosion": this.hiss(0.9, 0.45, 1600, 50); this.tone(80, 0.8, "sine", 0.18, 28); break;
        case "hit": this.tone(320, 0.03, "square", 0.018, 200); break;
        case "crit": this.tone(1200, 0.07, "square", 0.04, 1800); this.tone(1800, 0.06, "square", 0.03, undefined, 0.05); break;
        case "block": this.tone(2000, 0.04, "square", 0.025, 1500); break;
        case "kill": this.tone(420, 0.1, "square", 0.035, 100); break;
        case "hurt": this.tone(180, 0.2, "sawtooth", 0.08, 70); break;
        case "shieldBreak": this.tone(1400, 0.15, "triangle", 0.05, 300); break;
        case "pickup": this.tone(660, 0.08, "square", 0.04, 990); this.tone(990, 0.08, "square", 0.04, 1320, 0.07); break;
        case "weapon": this.arp([523, 659, 784, 1046], 0.06, "square", 0.04); break;
        case "legendary":
          this.arp([523, 659, 784, 1046, 1318, 1568], 0.07, "square", 0.045, 0.14);
          this.arp([262, 330, 392], 0.14, "triangle", 0.05, 0.3);
          break;
        case "upgrade": this.arp([392, 523, 659, 784], 0.06, "square", 0.04); break;
        case "alarm":
          for (let i = 0; i < 3; i++) {
            this.tone(880, 0.16, "square", 0.05, undefined, i * 0.36);
            this.tone(620, 0.16, "square", 0.05, undefined, i * 0.36 + 0.18);
          }
          break;
        case "dash": this.hiss(0.15, 0.1, 2000, 6000); this.tone(300, 0.1, "triangle", 0.035, 900); break;
        case "overdrive": this.tone(200, 0.4, "sawtooth", 0.05, 820); this.tone(400, 0.4, "square", 0.02, 1600); break;
        case "drone": this.tone(1500, 0.03, "square", 0.012, 1700); break;
        case "phase": this.tone(900, 0.3, "sine", 0.06, 200); this.tone(1800, 0.25, "triangle", 0.02, 400); break;
        case "freeze": this.tone(2600, 0.16, "triangle", 0.05, 1200); this.hiss(0.15, 0.05, 6000, 3000); break;
        case "overheat": this.hiss(0.28, 0.12, 3200, 700); this.tone(300, 0.2, "square", 0.03, 140); break;
        case "switch": this.tone(1200, 0.03, "square", 0.025); this.tone(1600, 0.03, "square", 0.02, undefined, 0.035); break;
        case "select": this.tone(880, 0.05, "square", 0.03); break;
        case "laser": this.tone(1400, 0.25, "sine", 0.02, 1460); break;
        case "enemyShot": this.tone(500, 0.08, "square", 0.025, 240); break;
        case "teleport": this.tone(200, 0.15, "square", 0.03, 2000); break;
        case "waveClear": this.arp([523, 784, 1046, 1568], 0.08, "square", 0.045, 0.14); break;
        case "gameOver": this.arp([392, 330, 262, 196], 0.18, "sawtooth", 0.05, 0.3); break;
        case "empty": this.tone(150, 0.05, "square", 0.03); break;
        case "fuse": this.tone(1000, 0.04, "square", 0.03); break;
        case "rivalIn": this.arp([330, 392, 494, 659], 0.09, "square", 0.05, 0.16); this.hiss(0.4, 0.08, 800, 2600); break;
        case "rivalDown": this.arp([659, 523, 440, 330], 0.11, "square", 0.05, 0.2); this.tone(180, 0.4, "sawtooth", 0.05, 60); break;
        case "rivalPistol": this.tone(320, 0.1, "square", 0.05, 80); this.hiss(0.12, 0.12, 1600, 400); break;
        case "rivalGatling": for (let i = 0; i < 4; i++) this.tone(280 + i * 40, 0.05, "square", 0.035, 120, i * 0.05); break;
        case "rivalWhip": this.hiss(0.22, 0.16, 2200, 300); this.tone(180, 0.16, "triangle", 0.05, 60); break;
        case "sanjiKick": this.tone(220, 0.09, "square", 0.05, 70); this.hiss(0.1, 0.13, 2400, 600); break;
        case "skywalk": this.tone(880, 0.14, "triangle", 0.04, 1300); this.hiss(0.14, 0.05, 3000, 1400); break;
        case "diable": this.hiss(0.4, 0.16, 700, 2400); this.tone(120, 0.35, "sawtooth", 0.06, 300); break;
        case "onigiri": for (let i = 0; i < 3; i++) this.hiss(0.09, 0.16, 6000, 1200, i * 0.07); break;
        case "phoenix": this.hiss(0.3, 0.12, 1800, 500); this.tone(420, 0.22, "triangle", 0.04, 900); break;
        case "tatsumaki": for (let i = 0; i < 6; i++) this.tone(300 + (i % 2) * 220, 0.12, "triangle", 0.03, 700, i * 0.09); break;
        case "room": this.tone(1180, 0.3, "sine", 0.05, 1180); this.tone(1770, 0.34, "sine", 0.03, 1770, 0.04); break;
        case "shambles": this.tone(1500, 0.07, "square", 0.04); this.tone(2100, 0.08, "square", 0.035, undefined, 0.05); break;
        case "takt": this.tone(140, 0.16, "triangle", 0.06, 70); this.hiss(0.14, 0.1, 900, 260); break;
        case "gamma": this.tone(1500, 0.14, "sawtooth", 0.05, 420); this.hiss(0.12, 0.08, 4200, 1200); break;
        case "elthor": this.hiss(0.7, 0.4, 2600, 90); this.tone(90, 0.6, "sine", 0.16, 32); this.tone(1600, 0.2, "square", 0.05, 200); break;
        case "enelBlink": this.hiss(0.16, 0.14, 5200, 1400); this.tone(1900, 0.1, "square", 0.035, 700); break;
        case "vari": for (let i = 0; i < 3; i++) this.hiss(0.1, 0.1, 4800, 1600, i * 0.06); break;
        case "raigo": this.tone(70, 0.7, "sine", 0.1, 46); this.hiss(0.7, 0.1, 500, 1800); break;
        case "kurouzu": this.tone(220, 0.55, "sine", 0.09, 48); this.hiss(0.55, 0.08, 700, 180); break;
        case "absorb": this.tone(260, 0.24, "triangle", 0.06, 120); this.hiss(0.22, 0.07, 800, 300); break;
        case "quake": this.hiss(1, 0.46, 1400, 40); this.tone(70, 0.9, "sine", 0.2, 26); this.tone(140, 0.5, "sawtooth", 0.07, 40); break;
      }
    } catch {
      // Audio is cosmetic.
    }
  }
}
