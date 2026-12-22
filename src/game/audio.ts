export type SfxName =
  | "pistol" | "smg" | "shotgun" | "plasma" | "cryo" | "flame" | "saw" | "chain"
  | "rocket" | "katana" | "rail" | "railCharge" | "blackhole" | "explosion"
  | "bigExplosion" | "hit" | "crit" | "block" | "kill" | "hurt" | "pickup"
  | "weapon" | "legendary" | "upgrade" | "alarm" | "dash" | "overdrive" | "drone"
  | "phase" | "freeze" | "overheat" | "switch" | "select" | "laser" | "enemyShot"
  | "teleport" | "waveClear" | "gameOver" | "empty" | "fuse" | "shieldBreak";

const THROTTLE: Partial<Record<SfxName, number>> = {
  flame: 0.07, hit: 0.045, drone: 0.08, smg: 0.05, block: 0.06, kill: 0.04,
  explosion: 0.05, enemyShot: 0.05, crit: 0.05, laser: 0.1,
};

/* Minor / dorian flavour per stage so each arena has its own mood. */
const SCALES: Record<string, number[]> = {
  foundry: [0, 3, 5, 7, 10],
  cryo: [0, 2, 3, 7, 9],
  magma: [0, 1, 5, 7, 8],
  biolab: [0, 2, 3, 5, 7],
  spire: [0, 4, 7, 11, 14],
  voidrift: [0, 1, 6, 7, 10],
};

/**
 * Procedural chiptune loop. Scheduling happens from the engine's frame loop
 * (never setInterval), so there is no extra timer to clean up.
 */
export class Music {
  on: boolean;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private stage = "foundry";
  private step = 0;
  private nextAt = 0;
  private bpm = 104;

  constructor(on: boolean) {
    this.on = on;
  }

  unlock() {
    if (!this.on) return;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.16;
        this.master.connect(this.ctx.destination);
        this.nextAt = this.ctx.currentTime + 0.05;
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  setStage(id: string) {
    this.stage = id;
  }

  toggle() {
    this.on = !this.on;
    if (this.on) this.unlock();
    else if (this.master && this.ctx) this.master.gain.value = 0;
  }

  close() {
    if (this.ctx) void this.ctx.close().catch(() => undefined);
    this.ctx = null;
  }

  /** Called every frame; schedules notes up to 120ms ahead of the clock. */
  tick() {
    if (!this.on) return;
    this.unlock();
    if (!this.ctx || !this.master) return;
    const spb = 60 / this.bpm / 2; // 16th notes
    const scale = SCALES[this.stage] ?? SCALES.foundry;
    const root = this.stage === "magma" ? 87 : this.stage === "voidrift" ? 92 : 110;
    let guard = 0;
    while (this.nextAt < this.ctx.currentTime + 0.12 && guard++ < 16) {
      const s = this.step;
      const t = this.nextAt;
      const beat = s % 8;
      // Bass pulse every beat, arpeggio on the scale, hat on odd 16ths.
      if (beat === 0 || beat === 4) {
        this.note(root / 2, t, 0.16, "triangle", 0.5, scale[(s / 4 | 0) % scale.length]);
      }
      if (s % 2 === 0) {
        const deg = scale[(s / 2 | 0) % scale.length];
        this.note(root * 2, t, 0.09, "square", 0.22, deg);
      }
      if (s % 8 === 6) this.note(root * 3, t, 0.05, "square", 0.12, scale[2]);
      this.step = (s + 1) % 64;
      this.nextAt += spb;
    }
  }

  private note(base: number, t: number, dur: number, type: OscillatorType, vol: number, semis: number) {
    if (!this.ctx || !this.master) return;
    try {
      const f = base * Math.pow(2, semis / 12);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch {
      /* music is cosmetic */
    }
  }
}

export class Sfx {
  enabled: boolean;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private last = new Map<SfxName, number>();

  constructor(enabled: boolean) {
    this.enabled = enabled;
  }

  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.55;
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 1);
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
      this.prime();
    } catch {
      this.ctx = null;
    }
  }

  setEnabled(value: boolean) {
    this.enabled = value;
    if (value) this.unlock();
  }

  close() {
    if (this.ctx) void this.ctx.close().catch(() => undefined);
    this.ctx = null;
  }

  /** iOS needs one inaudible buffer played inside the gesture to enable sound. */
  private prime() {
    if (!this.ctx || !this.master) return;
    try {
      const buf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      g.gain.value = 0;
      src.buffer = buf;
      src.connect(g);
      g.connect(this.master);
      src.start(0);
    } catch {
      /* priming is best-effort */
    }
  }

  private tone(f: number, dur: number, type: OscillatorType, vol: number, end?: number, delay = 0) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (end) o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hiss(dur: number, vol: number, f1: number, f2: number, delay = 0) {
    if (!this.ctx || !this.master || !this.noise) return;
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
    g.connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private arp(notes: number[], step: number, type: OscillatorType, vol: number, dur = 0.1) {
    notes.forEach((n, i) => this.tone(n, dur, type, vol, undefined, i * step));
  }

  play(name: SfxName) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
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
      }
    } catch {
      // Audio is cosmetic.
    }
  }
}
