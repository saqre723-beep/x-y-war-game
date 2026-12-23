import { drawPixelText } from "./pixelFont";
import { enemySprite } from "./sprites";
import type { EnemyKind, StageDef, StageTheme } from "./types";

/** Width of the neon frame painted around the arena floor. */
export const FRAME = 4;

function sheet(w: number, h: number) {
  const image = document.createElement("canvas");
  image.width = Math.max(1, Math.round(w));
  image.height = Math.max(1, Math.round(h));
  return { image, g: image.getContext("2d") };
}

function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Far layer: soft glows over a faint grid. Fills any screen shape, so there are never black bars. */
export function paintDeep(w: number, h: number, theme: StageTheme) {
  const { image, g } = sheet(w, h);
  if (!g) return image;
  g.fillStyle = theme.deep;
  g.fillRect(0, 0, w, h);
  const [first, second, third] = theme.glow;
  const glows: [number, number, number, string][] = [
    [w * 0.12, h * 0.25, h * 0.55, rgba(first, 0.13)],
    [w * 0.88, h * 0.72, h * 0.6, rgba(second, 0.12)],
    [w * 0.6, h * 0.1, h * 0.35, rgba(third, 0.06)],
    [w * 0.3, h * 0.95, h * 0.4, rgba(second, 0.06)],
  ];
  for (const [x, y, r, color] of glows) {
    const fade = g.createRadialGradient(x, y, 0, x, y, r);
    fade.addColorStop(0, color);
    fade.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = rgba(first, 0.12);
  for (let x = 0; x < w; x += 24) g.fillRect(x, 0, 1, h);
  for (let y = 0; y < h; y += 24) g.fillRect(0, y, w, 1);
  g.fillStyle = rgba(second, 0.4);
  for (let x = 0; x < w; x += 24) {
    for (let y = 0; y < h; y += 24) if ((x * 7 + y * 3) % 5 === 0) g.fillRect(x - 1, y - 1, 3, 3);
  }
  return image;
}

/** Arena floor of `w` x `h` with its frame around it, so the image is FRAME larger on every side. */
export function paintFloor(w: number, h: number, theme: StageTheme) {
  const { image, g } = sheet(w + FRAME * 2, h + FRAME * 2);
  if (!g) return image;
  let seed = 1337;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const [first, second, third] = theme.glow;

  g.fillStyle = "#0b0d16";
  g.fillRect(0, 0, image.width, image.height);
  g.fillStyle = rgba(first, 0.55);
  g.fillRect(1, 1, image.width - 2, 1);
  g.fillRect(1, 1, 1, image.height - 2);
  g.fillStyle = rgba(second, 0.55);
  g.fillRect(1, image.height - 2, image.width - 2, 1);
  g.fillRect(image.width - 2, 1, 1, image.height - 2);

  g.save();
  g.beginPath();
  g.rect(FRAME, FRAME, w, h);
  g.clip();
  g.translate(FRAME, FRAME);
  for (let y = 0; y < h; y += 16) {
    for (let x = 0; x < w; x += 16) {
      g.fillStyle = `rgba(${theme.floor[(x / 16 + y / 16) & 1]},0.92)`;
      g.fillRect(x, y, 15, 15);
      g.fillStyle = "rgba(255,255,255,0.035)";
      g.fillRect(x, y, 15, 1);
      g.fillStyle = "rgba(0,0,0,0.25)";
      g.fillRect(x, y + 14, 15, 1);
      if (random() < 0.12) {
        g.fillStyle = "rgba(10,12,20,0.9)";
        for (const [dx, dy] of [[2, 2], [11, 2], [2, 11], [11, 11]]) g.fillRect(x + dx, y + dy, 2, 2);
      }
      if (random() < 0.05) {
        const lit = random() < 0.4;
        g.fillStyle = lit ? rgba(third, 0.28) : "rgba(8,10,16,0.95)";
        for (let i = 0; i < 4; i++) g.fillRect(x + 3, y + 3 + i * 3, 9, 1);
      }
      if (random() < 0.06) {
        g.fillStyle = "rgba(6,8,12,0.8)";
        let cx = x + Math.floor(random() * 12);
        let cy = y + Math.floor(random() * 12);
        for (let i = 0; i < 6; i++) {
          g.fillRect(cx, cy, 1, 1);
          cx += Math.floor(random() * 3) - 1;
          cy += 1;
        }
      }
    }
  }
  g.fillStyle = rgba(third, 0.24);
  for (let x = 2; x < w - 2; x += 6) {
    g.fillRect(x, 1, 3, 2);
    g.fillRect(x, h - 3, 3, 2);
  }
  g.fillStyle = rgba(first, 0.1);
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    for (const r of [24, 38]) g.fillRect(Math.round(w / 2 + Math.cos(a) * r), Math.round(h / 2 + Math.sin(a) * r), 1, 1);
  }
  g.restore();
  return image;
}

export function paintVignette(w: number, h: number) {
  const { image, g } = sheet(w, h);
  if (!g) return image;
  const reach = Math.hypot(w, h) / 2;
  const fade = g.createRadialGradient(w / 2, h / 2, reach * 0.45, w / 2, h / 2, reach);
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(1, "rgba(0,0,0,0.55)");
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h);
  return image;
}

const art = new Map<string, HTMLCanvasElement>();

/** Picture for a stage card: its own floor and colors, its typical enemies and its boss. */
export function stageArt(stage: StageDef) {
  const cached = art.get(stage.id);
  if (cached) return cached;
  const w = 128;
  const h = 72;
  const { image, g } = sheet(w, h);
  if (g) {
    g.imageSmoothingEnabled = false;
    g.drawImage(paintDeep(w, h, stage.theme), 0, 0);
    g.drawImage(paintFloor(w, 46, stage.theme), -FRAME, 12 - FRAME);
    stage.theme.glow.forEach((color, i) => {
      for (let x = 10 + i * 16; x < w; x += 48) {
        g.fillStyle = rgba(color, 0.3);
        g.fillRect(x - 3, 10, 7, 5);
        g.fillStyle = color;
        g.fillRect(x - 1, 12, 3, 1);
      }
    });
    const put = (kind: EnemyKind, x: number, y: number) => {
      const sprite = enemySprite(kind, false, false, kind === "boss" ? stage.theme.glow[0] : "");
      g.fillStyle = "rgba(0,0,0,0.4)";
      g.fillRect(x - sprite.width / 2, y + sprite.height / 2 - 1, sprite.width, 2);
      g.drawImage(sprite, Math.round(x - sprite.width / 2), Math.round(y - sprite.height / 2));
    };
    const usual = Object.keys(stage.mix) as EnemyKind[];
    const [left = "runner", right = "grunt"] = usual;
    if (stage.num) {
      put("boss", w / 2, 28);
      put(left, 26, 32);
      put(right, w - 26, 30);
    } else {
      put("mage", 24, 30);
      put("brute", w - 26, 30);
      drawPixelText(g, "∞", w / 2, 18, stage.theme.glow[0], 21, "center");
    }
  }
  art.set(stage.id, image);
  return image;
}
