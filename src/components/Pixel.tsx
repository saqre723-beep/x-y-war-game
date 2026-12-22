import { useEffect, useRef } from "react";
import { PIXEL_FONT } from "../game/sprites";

/** Draws a cached procedural sprite canvas at an integer scale. */
export function SpriteCanvas({
  source,
  scale,
  className,
}: {
  source: HTMLCanvasElement;
  scale: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = source.width * scale;
    c.height = source.height * scale;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(source, 0, 0, c.width, c.height);
  }, [source, scale]);
  return <canvas ref={ref} className={`pixelated ${className ?? ""}`} aria-hidden="true" />;
}

/** Big glowing bitmap-font heading rendered with crisp canvas pixels. */
export function PixelText({
  text,
  scale = 8,
  colors,
  glow = true,
  className,
  label,
}: {
  text: string;
  scale?: number;
  colors: string[];
  glow?: boolean;
  className?: string;
  label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const chars = text.toUpperCase().split("");
    const gap = 1;
    const widths = chars.map((ch) => (PIXEL_FONT[ch] ?? PIXEL_FONT[" "])[0].length);
    const cols = widths.reduce((s, w) => s + w + gap, -gap);
    const pad = 3;
    c.width = (cols + pad * 2) * scale;
    c.height = (7 + pad * 2 + 1) * scale;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    let cx = pad;
    let colorIdx = 0;
    chars.forEach((ch, i) => {
      const glyph = PIXEL_FONT[ch] ?? PIXEL_FONT[" "];
      const color = colors[Math.min(colorIdx, colors.length - 1)];
      if (ch !== " ") colorIdx++;
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < glyph[y].length; x++) {
          if (glyph[y][x] !== "#") continue;
          const px = (cx + x) * scale;
          const py = (pad + y) * scale;
          ctx.shadowBlur = 0;
          ctx.fillStyle = "rgba(0,0,0,0.85)";
          ctx.fillRect(px + scale * 0.5, py + scale, scale, scale);
          if (glow) {
            ctx.shadowColor = color;
            ctx.shadowBlur = scale * 2.2;
          }
          ctx.fillStyle = color;
          ctx.fillRect(px, py, scale, scale);
          ctx.shadowBlur = 0;
          ctx.fillStyle = "rgba(255,255,255,0.45)";
          ctx.fillRect(px, py, scale, Math.max(1, Math.floor(scale / 4)));
        }
      }
      cx += widths[i] + gap;
    });
  }, [text, scale, colors, glow]);
  return <canvas ref={ref} className={`pixelated ${className ?? ""}`} role="img" aria-label={label ?? text} />;
}
