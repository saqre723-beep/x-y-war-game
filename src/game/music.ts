export type TrackName = "menu" | "battle" | "boss";

/**
 * One character per 16th note. In melodic lines a digit or letter is a height above the chord root in
 * semitones ("c" is an octave), "t" and "T" are the chord's third, and "." is a rest.
 */
interface Track {
  bpm: number;
  /** Chord roots in semitones from the key, one per bar. */
  chords: number[];
  bass: string;
  arp: string;
  arpVolume: number;
  kick: string;
  snare: string;
  hat: string;
}

const TRACKS: Record<TrackName, Track> = {
  menu: {
    bpm: 88, chords: [0, -4, 3, -2],
    bass: "0.......0...7...", arp: "0.t.7.c.T.c.7.t.", arpVolume: 0.05,
    kick: "................", snare: "................", hat: "..x...x...x...x.",
  },
  battle: {
    bpm: 126, chords: [0, 0, -4, -2],
    bass: "0.0c0.0.0.0c0.7.", arp: "0t7c0t7c0t7cTt7c", arpVolume: 0.032,
    kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...xx",
  },
  boss: {
    bpm: 150, chords: [0, 1, 0, -2],
    bass: "00.00.0c00.00.01", arp: "c.7.t.7.c.7.T.7.", arpVolume: 0.042,
    kick: "x.x.x...x.x.x...", snare: "....x.......x.x.", hat: "x.x.x.x.x.x.x.x.",
  },
};

/** How far ahead notes are handed to the audio clock. Longer than any normal frame. */
const LOOKAHEAD = 0.14;

/** Chiptune step sequencer. It is driven by the game loop, so there are no timers to leak. */
export class Music {
  private name: TrackName | null = null;
  private key = 0;
  private step = 0;
  private next = 0;

  tick(ctx: AudioContext, out: AudioNode, noise: AudioBuffer, name: TrackName, key: number) {
    if (name !== this.name || key !== this.key) {
      this.name = name;
      this.key = key;
      this.step = 0;
      this.next = ctx.currentTime + 0.06;
    }
    // Back from the background: carry on from now instead of catching up on missed notes.
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.03;
    const track = TRACKS[name];
    while (this.next < ctx.currentTime + LOOKAHEAD) {
      this.playStep(ctx, out, noise, track, this.next);
      this.next += 15 / track.bpm;
      this.step = (this.step + 1) % (16 * track.chords.length);
    }
  }

  private playStep(ctx: AudioContext, out: AudioNode, noise: AudioBuffer, track: Track, at: number) {
    const i = this.step % 16;
    const chord = track.chords[Math.floor(this.step / 16)];
    const third = chord === 0 ? 3 : 4;
    const height = (c: string) => (c === "." ? null : c === "t" ? third : c === "T" ? third + 12 : parseInt(c, 16));
    const pitch = (semitones: number) => 55 * 2 ** ((this.key + chord + semitones) / 12);
    const length = 15 / track.bpm;
    const bass = height(track.bass[i]);
    if (bass !== null) this.note(ctx, out, "triangle", pitch(bass), pitch(bass), at, length * 1.6, 0.26);
    const arp = height(track.arp[i]);
    if (arp !== null) this.note(ctx, out, "square", pitch(arp + 36), pitch(arp + 36), at, length * 0.9, track.arpVolume);
    if (track.kick[i] === "x") this.note(ctx, out, "sine", 140, 42, at, 0.13, 0.42);
    if (track.snare[i] === "x") this.hit(ctx, out, noise, at, 0.12, 0.13, 1400);
    if (track.hat[i] === "x") this.hit(ctx, out, noise, at, 0.035, 0.05, 7000);
  }

  private note(ctx: AudioContext, out: AudioNode, type: OscillatorType, from: number, to: number, at: number, length: number, volume: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  private hit(ctx: AudioContext, out: AudioNode, noise: AudioBuffer, at: number, length: number, volume: number, cutoff: number) {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = noise;
    filter.type = "highpass";
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(out);
    source.start(at, Math.random() * 0.8);
    source.stop(at + length + 0.02);
  }
}
