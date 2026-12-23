import { useEffect, useRef } from "react";
import { drawPixelText, measurePixelText, PIXEL_FONT, pixelTextHeight } from "../game/pixelFont";

/** Shows a sprite. `scale` sets a fixed size; without it the size comes from CSS. */
export function SpriteCanvas({ source, scale, className = "" }: { source: HTMLCanvasElement; scale?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = source.width;
    canvas.height = source.height;
    canvas.getContext("2d")?.drawImage(source, 0, 0);
  }, [source]);
  return (
    <canvas
      ref={ref}
      className={`pixelated ${className}`}
      style={scale ? { width: source.width * scale, height: source.height * scale } : undefined}
      aria-hidden="true"
    />
  );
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

/**
 * Bitmap-font label. Unlike page text it ignores the phone's font-size setting, so it never overflows.
 * CSS can resize every label in an area by setting `--px` (screen pixels per font pixel).
 */
export function PixelLabel({ text, color, scale = 1.5 }: { text: string; color: string; scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const width = measurePixelText(text, 8) + 1;
  const height = pixelTextHeight(8) + 1;
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    drawPixelText(ctx, text, 0, 0, color, 8);
  }, [text, color, width, height]);
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      className="pixelated"
      style={{ width: `calc(${width}px * var(--px, ${scale}))`, height: `calc(${height}px * var(--px, ${scale}))` }}
      aria-hidden="true"
    />
  );
}
