/**
 * Bitmap fonts for everything written on the game canvas. System fonts blur at 480x270 and differ
 * from phone to phone; these stay crisp and take up exactly the same space on every device.
 */
type Glyphs = Record<string, string[]>;

/** 5x7 capitals: names, headings and anything that must be readable at arm's length. */
export const PIXEL_FONT: Glyphs = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["###", ".#.", ".#.", ".#.", ".#.", ".#.", "###"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "..##.", ".#...", "#....", "#####"],
  "3": [".###.", "#...#", "....#", "..##.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": ["...", "...", "...", "...", "...", "...", "..."],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "-": ["....", "....", "....", "####", "....", "....", "...."],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  ".": ["..", "..", "..", "..", "..", "##", "##"],
  ":": ["..", "##", "##", "..", "##", "##", ".."],
  "!": ["##", "##", "##", "##", "##", "..", "##"],
  "%": ["##..#", "##..#", "...#.", "..#..", ".#...", "#..##", "#..##"],
  x: [".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  "∞": [".......", ".......", ".##.##.", "#..#..#", ".##.##.", ".......", "......."],
};

/** 3x5 (M, N and W are wider): damage numbers and secondary labels. */
const SMALL_FONT: Glyphs = {
  A: [".#.", "#.#", "###", "#.#", "#.#"],
  B: ["##.", "#.#", "##.", "#.#", "##."],
  C: [".##", "#..", "#..", "#..", ".##"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
  E: ["###", "#..", "##.", "#..", "###"],
  F: ["###", "#..", "##.", "#..", "#.."],
  G: [".##", "#..", "#.#", "#.#", ".##"],
  H: ["#.#", "#.#", "###", "#.#", "#.#"],
  I: ["###", ".#.", ".#.", ".#.", "###"],
  J: ["..#", "..#", "..#", "#.#", ".#."],
  K: ["#.#", "#.#", "##.", "#.#", "#.#"],
  L: ["#..", "#..", "#..", "#..", "###"],
  M: ["#...#", "##.##", "#.#.#", "#...#", "#...#"],
  N: ["#..#", "##.#", "#.##", "#..#", "#..#"],
  O: [".#.", "#.#", "#.#", "#.#", ".#."],
  P: ["##.", "#.#", "##.", "#..", "#.."],
  Q: [".#.", "#.#", "#.#", "##.", ".##"],
  R: ["##.", "#.#", "##.", "#.#", "#.#"],
  S: [".##", "#..", ".#.", "..#", "##."],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  U: ["#.#", "#.#", "#.#", "#.#", "###"],
  V: ["#.#", "#.#", "#.#", "#.#", ".#."],
  W: ["#...#", "#...#", "#.#.#", "##.##", "#...#"],
  X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."],
  Z: ["###", "..#", ".#.", "#..", "###"],
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["###", "..#", "###", "#..", "###"],
  "3": ["###", "..#", ".##", "..#", "###"],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "###", "..#", "###"],
  "6": ["###", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", "..#", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "###"],
  " ": ["..", "..", "..", "..", ".."],
  "+": ["...", ".#.", "###", ".#.", "..."],
  "-": ["...", "...", "###", "...", "..."],
  "/": ["..#", "..#", ".#.", "#..", "#.."],
  ".": [".", ".", ".", ".", "#"],
  ":": [".", "#", ".", "#", "."],
  "!": ["#", "#", "#", ".", "#"],
  "%": ["#.#", "..#", ".#.", "#..", "#.#"],
  "=": ["...", "###", "...", "###", "..."],
  x: ["...", "#.#", ".#.", "#.#", "..."],
  "∞": [".....", ".#.#.", "#.#.#", ".#.#.", "....."],
};

interface Style { font: Glyphs; id: string; scale: number }
interface Sheet { image: HTMLCanvasElement; height: number; cells: Map<string, { x: number; w: number }> }

const SHADOW = "#05060a";
const SMALL: Style = { font: SMALL_FONT, id: "s", scale: 1 };
const REGULAR: Style = { font: PIXEL_FONT, id: "r", scale: 1 };
const CHUNKY: Style = { font: SMALL_FONT, id: "s", scale: 2 };
const sheets = new Map<string, Sheet>();

/** Maps a nominal text size to a font and a whole-number scale, so pixels never land between pixels. */
function styleFor(size: number): Style {
  if (size < 7) return SMALL;
  if (size < 10.5) return REGULAR;
  if (size < 14) return CHUNKY;
  return { font: PIXEL_FONT, id: "r", scale: Math.round(size / 7) };
}

/** One tiny sheet per font and color with the drop shadow baked in, so each glyph is a single draw. */
function sheetFor(style: Style, color: string): Sheet {
  const key = style.id + color;
  const cached = sheets.get(key);
  if (cached) return cached;
  const names = Object.keys(style.font);
  const image = document.createElement("canvas");
  const cells: Sheet["cells"] = new Map();
  image.width = names.reduce((sum, name) => sum + style.font[name][0].length + 1, 0);
  image.height = style.font.A.length + 1;
  const ctx = image.getContext("2d");
  let x = 0;
  for (const name of names) {
    const rows = style.font[name];
    const w = rows[0].length;
    cells.set(name, { x, w });
    if (ctx) {
      for (const [offset, fill] of [[1, SHADOW], [0, color]] as const) {
        ctx.fillStyle = fill;
        rows.forEach((row, y) => {
          for (let i = 0; i < w; i++) if (row[i] === "#") ctx.fillRect(x + i + offset, y + offset, 1, 1);
        });
      }
    }
    x += w + 1;
  }
  const sheet = { image, height: image.height, cells };
  sheets.set(key, sheet);
  return sheet;
}

const glyphOf = (font: Glyphs, ch: string) => font[ch] ?? font[ch.toUpperCase()] ?? font[" "];

export function measurePixelText(text: string, size: number) {
  const { font, scale } = styleFor(size);
  let width = -1;
  for (const ch of text) width += glyphOf(font, ch)[0].length + 1;
  return Math.max(0, width) * scale;
}

/** Height in canvas pixels, without the 1px shadow. */
export function pixelTextHeight(size: number) {
  const { font, scale } = styleFor(size);
  return font.A.length * scale;
}

export function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size: number,
  align: "left" | "center" | "right" = "left",
) {
  const style = styleFor(size);
  const { image, height, cells } = sheetFor(style, color);
  const { scale } = style;
  const width = align === "left" ? 0 : measurePixelText(text, size);
  let cx = Math.round(align === "center" ? x - width / 2 : x - width);
  const top = Math.round(y);
  for (const ch of text) {
    const cell = cells.get(ch) ?? cells.get(ch.toUpperCase()) ?? cells.get(" ");
    if (!cell) continue;
    const w = cell.w + 1;
    if (ch !== " ") ctx.drawImage(image, cell.x, 0, w, height, cx, top, w * scale, height * scale);
    cx += w * scale;
  }
}
