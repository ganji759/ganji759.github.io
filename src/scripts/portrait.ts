// Live ASCII portrait: the fastfetch face, drawn glyph by glyph on a canvas.
//  - sharp: one canvas pixel per screen pixel (up to 3x), and the resting
//    face is drawn once into a layer, so no glyph is ever resampled
//  - every cell is a letter: the lightest parts are inverse cells (a dark
//    letter on a light cell, as a terminal draws selected text)
//  - words: the face is made of skills. A hover (or a tap) shows them, and
//    now and then one word lights up on its own
//  - boot: rows decode from random glyphs, top to bottom (matrix: rain)
//  - blink: the eyes close for a moment every few seconds
//  - click: a ripple of scrambled glyphs runs out from the click point
//  - the cat (cat.ts): where it walks over the face, its paws mix up glyphs
//  - styles: natural (the default), gameboy, blueprint, matrix
// The loop only runs while something moves, and stops off screen.

import data from '../data/portrait.json';

type RGB = [number, number, number];

export type PortraitStyle = 'natural' | 'gameboy' | 'blueprint' | 'matrix';
export const PORTRAIT_STYLES: readonly PortraitStyle[] = ['natural', 'gameboy', 'blueprint', 'matrix'];

export interface Portrait {
	boot(): void;
	setStyle(style: PortraitStyle): void;
}

interface Cell {
	x: number;
	y: number;
	/** The resting glyph, from the tone ramp. */
	ch: string;
	/** Tone step, 0 (dark) to 15 (light), and the same as 0 to 1. 12 and up: an inverse cell. */
	tn: number;
	t: number;
	/** The photo's hue at an even brightness. */
	rgb: RGB;
	/** This cell's letter in the skills text, and the index of its word (-1: none). */
	word: string;
	occ: number;
	/** Ink in the current style. */
	ink: RGB;
	alpha: number;
	css: string;
	/** At rest: the glyph colour (dark in an inverse cell), and the cell colour under it ('' for none). */
	restCss: string;
	bg: string;
	/** The cell in canvas px, on whole pixels. */
	rx: number;
	ry: number;
	rw: number;
	rh: number;
	/** Boot: ms after the start at which this cell decodes. */
	t0: number;
	/** Paw print: end time (ms) and glyph. */
	foot: number;
	footCh: string;
	/** In an eye row: the lid (the cell above) that closes over it. */
	eye: boolean;
	lid: RGB;
	lidT: number;
}

interface Look {
	/** Effects light glyphs up toward this colour. */
	light: RGB;
	/** The colour behind the glyphs. Inverse cells take their dark letters from it. */
	base: RGB;
	/** Ink colour and opacity for a cell of this hue and tone. */
	ink(rgb: RGB, t: number): [RGB, number];
}

interface Ripple {
	x: number;
	y: number;
	t: number;
}

interface Drop {
	x: number;
	t: number;
}

// Timing and sizes. Sizes are CSS px; the code works in canvas px.
const BOOT_ROW_MS = 26;
const DECODE_MS = 260;
const RIPPLE_SPEED = 0.32; // px per ms
const RIPPLE_WIDTH = 16;
const LENS_RADIUS = 52;
const TOUCH_MS = 2400;
const FOOT_MS = 1700;
const BLINK_MS = 180;
const RAIN_SPEED = 0.045; // rows per ms
const DROP_SPEED = 0.024; // rows per ms
const MAX_CELL = 7.5; // widest cell
// Inverse cells (tones 12 to 15): the opacity of the light cell. A faint glow
// under tones 10 and 11 gives the light parts soft edges.
const INVERSE_BG = [0.36, 0.52, 0.68, 0.84];
const GLOW: Record<number, number> = { 10: 0.1, 11: 0.2 };

const WHITE: RGB = [240, 248, 242];
const TERM: RGB = [10, 15, 13]; // the terminal window behind the canvas (.term in Hero.astro)
// Game Boy greens, dark to light.
const GB: RGB[] = [
	[8, 24, 32],
	[52, 104, 86],
	[136, 192, 112],
	[224, 248, 208],
];
const SHEET: RGB = [17, 61, 107]; // blueprint paper
const NIGHT: RGB = [2, 11, 5]; // matrix screen

const DEFAULT_WORDS = ['pytorch', 'executorch', 'edge_ai', 'machine_learning', 'software_engineering', 'ai_agents'];

const mixRGB = (a: RGB, b: RGB, k: number): RGB => [
	Math.round(a[0] + (b[0] - a[0]) * k),
	Math.round(a[1] + (b[1] - a[1]) * k),
	Math.round(a[2] + (b[2] - a[2]) * k),
];
const css = (c: RGB, a = 1): string => (a >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`);
const rand = (n: number): number => Math.floor(Math.random() * n);
const smooth = (t: number): number => t * t * (3 - 2 * t);

const LOOKS: Record<PortraitStyle, Look> = {
	natural: { light: WHITE, base: TERM, ink: (rgb) => [rgb, 1] },
	// Gameboy is drawn in pixels; glyphs only show for effects.
	gameboy: { light: GB[0], base: GB[3], ink: () => [GB[0], 1] },
	blueprint: { light: [255, 255, 255], base: SHEET, ink: (_, t) => [[230, 242, 255], 0.3 + 0.7 * t] },
	// Matrix: green by tone, on a steep curve, so the shadows stay dim.
	matrix: { light: [214, 255, 224], base: NIGHT, ink: (_, t) => [mixRGB([0, 50, 18], [150, 255, 175], Math.pow(t, 1.4)), 1] },
};

export function initPortrait(canvas: HTMLCanvasElement, opts: { words?: string[] } = {}): Portrait {
	const ctx = canvas.getContext('2d');
	if (!ctx) return { boot() {}, setStyle() {} };
	const c = ctx;
	const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const ramp = Array.from(data.ramp);
	const randomGlyph = (): string => ramp[rand(ramp.length)];
	const cols = data.cols;
	const rows = data.rows;
	const words = opts.words?.length ? opts.words : DEFAULT_WORDS;

	// ---- cells ---------------------------------------------------------------

	const cells: Cell[] = [];
	const rowCells: Cell[][] = Array.from({ length: rows }, () => []);
	const colCells: Cell[][] = Array.from({ length: cols }, () => []);
	const grid = new Int32Array(cols * rows).fill(-1);
	data.lines.forEach((line, y) => {
		Array.from(line).forEach((ch, x) => {
			if (ch === ' ') return;
			const hex = data.colors[y].slice(x * 6, x * 6 + 6);
			const rgb: RGB = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
			const tn = parseInt(data.tones[y][x], 16);
			const cell: Cell = {
				x,
				y,
				ch,
				tn,
				t: tn / 15,
				rgb,
				word: '·',
				occ: -1,
				ink: rgb,
				alpha: 1,
				css: css(rgb),
				restCss: css(rgb),
				bg: '',
				rx: 0,
				ry: 0,
				rw: 1,
				rh: 1,
				t0: 0,
				foot: 0,
				footCh: ch,
				eye: false,
				lid: rgb,
				lidT: 0,
			};
			grid[y * cols + x] = cells.length;
			cells.push(cell);
			rowCells[y].push(cell);
			colCells[x].push(cell);
		});
	});
	const cellAt = (x: number, y: number): Cell | null => {
		if (x < 0 || y < 0 || x >= cols || y >= rows) return null;
		const i = grid[y * cols + x];
		return i < 0 ? null : cells[i];
	};

	// The skills text: whole words in each run of cells, '·' between them.
	const occCells: Cell[][] = [];
	{
		let next = 0;
		const take = (room: number): string | null => {
			for (let k = 0; k < words.length; k++) {
				const w = words[(next + k) % words.length];
				if (w.length <= room) {
					next = (next + k + 1) % words.length;
					return w;
				}
			}
			return null;
		};
		for (let y = 0; y < rows; y++) {
			let x = 0;
			while (x < cols) {
				if (!cellAt(x, y)) {
					x++;
					continue;
				}
				let end = x;
				while (end < cols && cellAt(end, y)) end++;
				let p = x;
				while (p < end) {
					const w = take(end - p);
					if (!w) break;
					const list: Cell[] = [];
					for (const letter of w) {
						const cell = cellAt(p++, y)!;
						cell.word = letter;
						cell.occ = occCells.length;
						list.push(cell);
					}
					occCells.push(list);
					p++; // the separator keeps '·'
				}
				x = end;
			}
		}
	}
	const longWords = occCells.map((list, i) => (list.length >= 4 ? i : -1)).filter((i) => i >= 0);

	// The eyes: in each eye box the darkest row closes; its lid is the cell above.
	for (const box of data.eyes) {
		const byRow = new Map<number, Cell[]>();
		for (const [x, y] of box) {
			const cell = cellAt(x, y);
			if (cell) byRow.set(y, [...(byRow.get(y) ?? []), cell]);
		}
		let best: Cell[] = [];
		let bestT = 2;
		for (const list of byRow.values()) {
			const mean = list.reduce((s, cell) => s + cell.t, 0) / list.length;
			if (mean < bestT) {
				bestT = mean;
				best = list;
			}
		}
		for (const cell of best) {
			const above = cellAt(cell.x, cell.y - 1);
			cell.eye = true;
			cell.lid = above ? above.rgb : cell.rgb;
			cell.lidT = above ? above.t : Math.min(1, cell.t + 0.3);
		}
	}

	// ---- state ---------------------------------------------------------------

	let style: PortraitStyle = 'natural';
	let look = LOOKS.natural;
	let cw = 7; // canvas px per cell (not whole: cell edges are rounded)
	let ch = 14;
	let dpr = 1;
	let font = '';
	let fontBold = '';
	let bootStart = -1e9;
	let bootEnd = -1e9;
	const colDelay = new Float32Array(cols);
	const pointer = { x: -999, y: -999, inside: false };
	const touch = { x: 0, y: 0, until: 0 };
	const ripples: Ripple[] = [];
	const drops: Drop[] = [];
	let glitchRow = -1;
	let glitchUntil = 0;
	let blinkAt = -1e9;
	let surf = { occ: -1, t: 0 };
	let running = false;
	let visible = true;
	// Blank until boot() runs, so the face appears when "fastfetch" is typed.
	let booted = false;

	// Layers, in canvas px: the style's backdrop, what lies under the glyphs
	// (the inverse cells and their glow, or the gameboy pixels), and the
	// resting glyphs.
	const back = document.createElement('canvas');
	const under = document.createElement('canvas');
	const rest = document.createElement('canvas');
	let hasBack = false;
	let hasUnder = false;

	const rowTop = (y: number): number => Math.round(y * ch);

	function setText(g: CanvasRenderingContext2D): void {
		g.font = font;
		g.textAlign = 'center';
		g.textBaseline = 'middle';
	}

	function glyphAt(g: CanvasRenderingContext2D, cell: Cell, glyph: string, fill: string, dx = 0): void {
		g.fillStyle = fill;
		g.fillText(glyph, cell.rx + cell.rw / 2 + dx, cell.ry + cell.rh / 2);
	}

	// ---- layers --------------------------------------------------------------

	function paintBack(): void {
		const b = back.getContext('2d');
		if (!b || !hasBack) return;
		const W = back.width;
		const H = back.height;
		const line = Math.max(1, Math.round(dpr));
		b.fillStyle = css(style === 'gameboy' ? GB[3] : style === 'matrix' ? NIGHT : SHEET);
		b.beginPath();
		b.roundRect(0, 0, W, H, Math.round(8 * dpr));
		b.fill();
		if (style !== 'blueprint') return;
		b.save();
		b.clip();
		// Grid: a fine line every 2 cells, a strong one every 8.
		const step = cw * 2;
		for (let i = 1; i * step < W; i++) {
			b.fillStyle = i % 4 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.13)';
			b.fillRect(Math.round(i * step), 0, line, H);
		}
		for (let i = 1; i * step < H; i++) {
			b.fillStyle = i % 4 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.13)';
			b.fillRect(0, Math.round(i * step), W, line);
		}
		// Centre lines through the face and the eyes.
		const chin = Math.round(rows * 0.74);
		let sum = 0;
		let n = 0;
		let left = cols;
		let right = 0;
		for (let y = 0; y < chin; y++) {
			const list = rowCells[y];
			if (!list.length) continue;
			const a = list[0].x;
			const z = list[list.length - 1].x + 1;
			sum += (a + z) / 2;
			n++;
			left = Math.min(left, a);
			right = Math.max(right, z);
		}
		const eyes = cells.filter((cell) => cell.eye);
		const eyeRow = eyes.length ? eyes.reduce((s, cell) => s + cell.y, 0) / eyes.length : rows * 0.36;
		const cx = Math.round((n ? sum / n : cols / 2) * cw);
		const ey = Math.round((eyeRow + 0.5) * ch);
		b.strokeStyle = 'rgba(255,255,255,0.42)';
		b.lineWidth = line;
		b.setLineDash([12 * dpr, 4 * dpr, 3 * dpr, 4 * dpr]);
		b.beginPath();
		b.moveTo(cx + line / 2, 3 * dpr);
		b.lineTo(cx + line / 2, rowTop(chin + 1));
		b.moveTo(Math.max(0, (left - 1) * cw), ey + line / 2);
		b.lineTo(Math.min(W, (right + 1) * cw), ey + line / 2);
		b.stroke();
		b.setLineDash([]);
		// A height dimension on the right, crown to chin, in mm.
		const dx = Math.round((cols - 2.5) * cw);
		const top = Math.round(3 * dpr);
		const bot = rowTop(chin);
		const head = 4 * dpr;
		b.fillStyle = 'rgba(255,255,255,0.75)';
		b.fillRect(Math.round(dx - 3 * cw), top, Math.round(3.6 * cw), line);
		b.fillRect(Math.round(dx - 3 * cw), bot, Math.round(3.6 * cw), line);
		b.font = `${Math.round(ch * 0.62)}px "JetBrains Mono", ui-monospace, monospace`;
		b.textAlign = 'center';
		b.textBaseline = 'middle';
		const label = '230';
		const gap = b.measureText(label).width / 2 + 4 * dpr;
		const mid = Math.round((top + bot) / 2);
		b.fillRect(dx, top, line, mid - gap - top);
		b.fillRect(dx, mid + gap, line, bot - mid - gap);
		for (const [y, s] of [
			[top, 1],
			[bot, -1],
		] as const) {
			b.beginPath();
			b.moveTo(dx + line / 2, y);
			b.lineTo(dx + line / 2 - head * 0.6, y + s * head * 1.8);
			b.lineTo(dx + line / 2 + head * 0.6, y + s * head * 1.8);
			b.closePath();
			b.fill();
		}
		b.save();
		b.translate(dx + line / 2, mid);
		b.rotate(-Math.PI / 2);
		b.fillText(label, 0, 0);
		b.restore();
		// The drawing number, in the empty corner at the bottom left.
		b.textAlign = 'left';
		b.textBaseline = 'bottom';
		b.font = `${Math.round(ch * 0.5)}px "JetBrains Mono", ui-monospace, monospace`;
		b.fillStyle = 'rgba(255,255,255,0.55)';
		b.fillText('PM-001', 7 * dpr, H - 6 * dpr);
		b.restore();
	}

	function paintUnder(): void {
		const u = under.getContext('2d');
		if (!u || !hasUnder) return;
		if (style === 'gameboy') {
			// 2 x 4 dithered pixels per cell. Light pixels are the screen itself.
			const sx = cw / 2;
			const sy = ch / 4;
			const gap = sx >= 6 ? 1 : 0; // LCD grid lines, when pixels are big enough
			for (let level = 0; level < 3; level++) {
				u.fillStyle = css(GB[level]);
				const code = 48 + level;
				data.px.forEach((row, j) => {
					const y0 = Math.round(j * sy);
					const y1 = Math.round((j + 1) * sy);
					for (let i = 0; i < row.length; i++) {
						if (row.charCodeAt(i) !== code) continue;
						const x0 = Math.round(i * sx);
						u.fillRect(x0, y0, Math.round((i + 1) * sx) - x0 - gap, y1 - y0 - gap);
					}
				});
			}
			return;
		}
		for (const cell of cells) {
			if (!cell.bg) continue;
			u.fillStyle = cell.bg;
			u.fillRect(cell.rx, cell.ry, cell.rw, cell.rh);
		}
	}

	function paintRest(): void {
		const g = rest.getContext('2d');
		if (!g || style === 'gameboy') return;
		setText(g);
		for (const cell of cells) if (cell.tn < 12) glyphAt(g, cell, cell.ch, cell.restCss);
		// Inverse cells: a bold letter, so it reads on the light cell.
		g.font = fontBold;
		for (const cell of cells) if (cell.tn >= 12) glyphAt(g, cell, cell.ch, cell.restCss);
	}

	function paintLayers(): void {
		hasBack = style !== 'natural';
		hasUnder = true;
		// A layer the style does not use takes no memory.
		for (const [layer, used] of [
			[back, hasBack],
			[under, hasUnder],
			[rest, style !== 'gameboy'],
		] as const) {
			layer.width = used ? canvas.width : 0;
			layer.height = used ? canvas.height : 0;
		}
		paintBack();
		paintUnder();
		paintRest();
	}

	function applyStyle(): void {
		look = LOOKS[style];
		for (const cell of cells) {
			[cell.ink, cell.alpha] = look.ink(cell.rgb, cell.t);
			cell.css = css(cell.ink, cell.alpha);
			cell.restCss = cell.css;
			cell.bg = '';
			if (cell.tn >= 12) {
				// Inverse: a light cell, lighter for a lighter tone, and a dark
				// letter in the same hue.
				const a = INVERSE_BG[cell.tn - 12];
				const lit = mixRGB(cell.ink, WHITE, 0.15 * (cell.tn - 11));
				cell.bg = css(lit, a);
				cell.restCss = css(mixRGB(look.base, lit, a * 0.28));
			} else if (GLOW[cell.tn]) cell.bg = css(cell.ink, GLOW[cell.tn] * cell.alpha);
		}
		paintLayers();
	}

	function resize(): void {
		const width = canvas.parentElement?.clientWidth || 300;
		dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
		// The canvas gets one pixel per screen pixel, so the browser never
		// scales it (scaling is what blurs a canvas).
		const W = Math.max(cols, Math.round(Math.min(MAX_CELL, width / cols) * cols * dpr));
		cw = W / cols;
		ch = cw * data.aspect;
		canvas.width = W;
		canvas.height = Math.round(ch * rows);
		canvas.style.width = `${W / dpr}px`;
		canvas.style.height = `${canvas.height / dpr}px`;
		// JetBrains Mono advances 0.6 em, so this size fills the cell width.
		font = `${(cw / 0.6).toFixed(2)}px "JetBrains Mono", ui-monospace, monospace`;
		fontBold = `700 ${font}`;
		for (const cell of cells) {
			cell.rx = Math.round(cell.x * cw);
			cell.rw = Math.round((cell.x + 1) * cw) - cell.rx;
			cell.ry = rowTop(cell.y);
			cell.rh = rowTop(cell.y + 1) - cell.ry;
		}
		setText(c);
		paintLayers();
		draw(performance.now());
	}

	// ---- drawing -------------------------------------------------------------

	function blit(src: HTMLCanvasElement, x: number, y: number, w: number, h: number, dx = 0): void {
		if (w > 0 && h > 0) c.drawImage(src, x, y, w, h, x + dx, y, w, h);
	}

	// Put back what lies under a cell's glyph, before an effect draws on it.
	function erase(cell: Cell, withUnder = true): void {
		c.clearRect(cell.rx, cell.ry, cell.rw, cell.rh);
		if (hasBack) blit(back, cell.rx, cell.ry, cell.rw, cell.rh);
		if (hasUnder && withUnder) blit(under, cell.rx, cell.ry, cell.rw, cell.rh);
	}

	// An effect glyph: lit toward the style's light by `mix` (0 to 1).
	function effect(cell: Cell, glyph: string, mix: number): void {
		if (style === 'gameboy') {
			// A small text box, as on the Game Boy screen.
			c.fillStyle = css(mix > 0.45 ? GB[3] : GB[2]);
			c.fillRect(cell.rx, cell.ry, cell.rw, cell.rh);
			c.fillStyle = css(GB[0]);
			c.fillText(glyph, cell.rx + cell.rw / 2, cell.ry + cell.rh / 2);
			return;
		}
		// On the dark ground, also in an inverse cell, so the lit glyph reads.
		erase(cell, false);
		const fill = mix > 0 ? css(mixRGB(cell.ink, look.light, mix), cell.alpha + (1 - cell.alpha) * mix) : cell.css;
		glyphAt(c, cell, glyph, fill);
	}

	function blinkAmount(now: number): number {
		const t = now - blinkAt;
		if (t < 0 || t > BLINK_MS) return 0;
		const q = BLINK_MS * 0.3;
		return t < q ? t / q : t > BLINK_MS - q ? (BLINK_MS - t) / q : 1;
	}

	function surfaceAmount(now: number): number {
		const t = now - surf.t;
		if (t < 0) return 0;
		if (t < 260) return t / 260;
		if (t < 1700) return 1;
		if (t < 2100) return (2100 - t) / 400;
		surf.occ = -1;
		return 0;
	}

	function drawBoot(now: number): void {
		const W = canvas.width;
		const t = now - bootStart;
		if (style === 'matrix') {
			// Rain: each column falls from the top; a cell settles once the head passes.
			for (let x = 0; x < cols; x++) {
				const list = colCells[x];
				if (!list.length) continue;
				const settled = Math.floor((t - colDelay[x] - 320) * RAIN_SPEED - 3);
				if (settled >= 0) {
					const x0 = Math.round(x * cw);
					const w = Math.round((x + 1) * cw) - x0;
					const h = rowTop(Math.min(rows, settled + 1));
					blit(under, x0, 0, w, h);
					blit(rest, x0, 0, w, h);
				}
				for (const cell of list) {
					if (cell.y <= settled) continue;
					const age = t - colDelay[x] - (cell.y + 3) / RAIN_SPEED;
					if (age < 0) break;
					effect(cell, age < 120 ? randomGlyph() : cell.ch, 0.85 * (1 - age / 320));
				}
			}
			c.fillStyle = css(look.light);
			for (let x = 0; x < cols; x++) {
				const head = (t - colDelay[x]) * RAIN_SPEED - 3;
				if (head < -1 || head > rows + 1) continue;
				c.fillText(randomGlyph(), (x + 0.5) * cw, Math.round((head + 0.5) * ch));
			}
			return;
		}
		// Rows decode top to bottom, each on its own part of the layer under them.
		const shown = Math.max(0, Math.min(rows, Math.floor(t / BOOT_ROW_MS)));
		if (hasUnder && shown > 0) blit(under, 0, 0, W, rowTop(shown));
		if (style === 'gameboy') return;
		for (let y = 0; y < rows; y++) {
			const rowT = t - y * BOOT_ROW_MS;
			if (rowT < 0) break;
			if (rowT >= 140 + DECODE_MS) {
				blit(rest, 0, rowTop(y), W, rowTop(y + 1) - rowTop(y));
				continue;
			}
			for (const cell of rowCells[y]) {
				const ct = t - cell.t0;
				if (ct < 0) continue;
				if (ct >= DECODE_MS) blit(rest, cell.rx, cell.ry, cell.rw, cell.rh);
				else if (cell.tn >= 12) glyphAt(c, cell, randomGlyph(), cell.restCss);
				else glyphAt(c, cell, randomGlyph(), css(mixRGB(cell.ink, look.light, 0.6 * (1 - ct / DECODE_MS)), cell.alpha));
			}
		}
	}

	function draw(now: number): boolean {
		const W = canvas.width;
		c.clearRect(0, 0, W, canvas.height);
		if (!booted) return false;
		if (hasBack) c.drawImage(back, 0, 0);
		if (now < bootEnd) {
			drawBoot(now);
			return true;
		}
		if (hasUnder) c.drawImage(under, 0, 0);
		if (style !== 'gameboy') c.drawImage(rest, 0, 0);

		let busy = false;
		const rain = style === 'matrix';

		// Drop finished ripples and drops.
		const maxR = Math.hypot(W, canvas.height);
		for (let i = ripples.length - 1; i >= 0; i--) {
			if ((now - ripples[i].t) * RIPPLE_SPEED * dpr > maxR + RIPPLE_WIDTH * dpr) ripples.splice(i, 1);
		}
		for (let i = drops.length - 1; i >= 0; i--) {
			if ((now - drops[i].t) * DROP_SPEED - 7 > rows) drops.splice(i, 1);
		}
		if (ripples.length || drops.length) busy = true;

		// A glitch: one row jumps sideways for a moment.
		const glitching = now < glitchUntil && !rain && glitchRow >= 0;
		if (glitching) {
			busy = true;
			const y0 = rowTop(glitchRow);
			const h = rowTop(glitchRow + 1) - y0;
			const dx = Math.round(3 * dpr);
			c.clearRect(0, y0, W, h);
			if (hasBack) blit(back, 0, y0, W, h);
			blit(under, 0, y0, W - dx, h, dx);
			if (style !== 'gameboy') {
				for (const cell of rowCells[glitchRow]) {
					const fill = cell.tn >= 12 ? cell.restCss : css(mixRGB(cell.ink, look.light, 0.5), cell.alpha);
					glyphAt(c, cell, randomGlyph(), fill, dx);
				}
			}
		}

		const blink = reduceMotion ? 0 : blinkAmount(now);
		if (now - blinkAt < BLINK_MS) busy = true;
		const surfK = surf.occ >= 0 ? surfaceAmount(now) : 0;
		if (surfK > 0) busy = true;

		// The lens: the mouse, or a recent tap.
		let lens: { x: number; y: number; k: number } | null = null;
		if (pointer.inside) lens = { x: pointer.x, y: pointer.y, k: 1 };
		else if (now < touch.until) {
			lens = { x: touch.x, y: touch.y, k: Math.min(1, (touch.until - now) / 400) };
			busy = true;
		}
		const R = LENS_RADIUS * dpr;
		const hot = lens ? (cellAt(Math.floor(lens.x / cw), Math.floor(lens.y / ch))?.occ ?? -1) : -1;

		for (const cell of cells) {
			if (glitching && cell.y === glitchRow) continue;
			const px = cell.rx + cell.rw / 2;
			const py = cell.ry + cell.rh / 2;
			let glyph = cell.ch;
			let mix = 0;
			let fx = false;

			// Words: the lens, the word under the pointer, a word that lights up.
			let reveal = 0;
			if (lens) {
				const d = Math.hypot(px - lens.x, py - lens.y);
				if (d < R) reveal = (0.35 + 0.65 * smooth(1 - d / R)) * lens.k;
				if (cell.occ >= 0 && cell.occ === hot) reveal = Math.max(reveal, lens.k);
			}
			if (surfK > 0 && cell.occ === surf.occ) reveal = Math.max(reveal, surfK);
			if (reveal > 0.12) {
				glyph = cell.word;
				mix = 0.3 + 0.62 * reveal;
				fx = true;
			}

			for (const rp of ripples) {
				const off = Math.abs(Math.hypot(px - rp.x, py - rp.y) - (now - rp.t) * RIPPLE_SPEED * dpr);
				if (off < RIPPLE_WIDTH * dpr) {
					const k = 1 - off / (RIPPLE_WIDTH * dpr);
					mix = Math.max(mix, k * 0.9);
					if (Math.random() < k * 0.8) glyph = randomGlyph();
					fx = true;
				}
			}

			if (now < cell.foot) {
				glyph = cell.footCh;
				mix = Math.max(mix, (0.75 * (cell.foot - now)) / FOOT_MS);
				fx = true;
				busy = true;
			}

			if (rain) {
				for (const dr of drops) {
					if (dr.x !== cell.x) continue;
					const behind = (now - dr.t) * DROP_SPEED - 2 - cell.y;
					if (behind >= 0 && behind < 5) {
						mix = Math.max(mix, 0.9 * (1 - behind / 5));
						if (behind < 1) glyph = randomGlyph();
						fx = true;
					}
				}
			}

			if (blink > 0 && cell.eye) {
				if (style === 'gameboy') {
					// The lid: the pixels from the cell above slide over the eye.
					if (blink > 0.3) {
						erase(cell, false);
						c.drawImage(under, cell.rx, rowTop(cell.y - 1), cell.rw, cell.rh, cell.rx, cell.ry, cell.rw, cell.rh);
					}
					continue;
				}
				const [lid, lidA] = look.ink(cell.lid, cell.lidT);
				erase(cell, false);
				glyphAt(c, cell, blink > 0.45 ? '-' : glyph, css(mixRGB(cell.ink, lid, blink), cell.alpha + (lidA - cell.alpha) * blink));
				continue;
			}

			if (fx) effect(cell, glyph, mix);
		}

		return busy;
	}

	function frame(now: number): void {
		if (!visible) {
			running = false;
			return;
		}
		if (draw(now)) requestAnimationFrame(frame);
		else running = false;
	}

	function kick(): void {
		if (running) return;
		running = true;
		requestAnimationFrame(frame);
	}

	function boot(): void {
		booted = true;
		// The web font may have loaded since the layers were painted.
		paintLayers();
		if (reduceMotion) {
			bootEnd = -1e9;
			draw(performance.now());
			return;
		}
		for (const cell of cells) cell.t0 = cell.y * BOOT_ROW_MS + Math.random() * 140;
		let last = 0;
		for (let x = 0; x < cols; x++) {
			colDelay[x] = Math.random() * 700;
			last = Math.max(last, colDelay[x]);
		}
		bootStart = performance.now();
		bootEnd =
			style === 'matrix'
				? bootStart + last + (rows + 3) / RAIN_SPEED + 340
				: style === 'gameboy'
					? bootStart + rows * BOOT_ROW_MS
					: bootStart + rows * BOOT_ROW_MS + 140 + DECODE_MS;
		kick();
	}

	function setStyle(next: PortraitStyle): void {
		if (!LOOKS[next] || next === style) return;
		style = next;
		drops.length = 0;
		applyStyle();
		draw(performance.now());
	}

	// ---- input ---------------------------------------------------------------

	function local(clientX: number, clientY: number): { x: number; y: number } {
		const rect = canvas.getBoundingClientRect();
		const s = rect.width ? canvas.width / rect.width : dpr;
		return { x: (clientX - rect.left) * s, y: (clientY - rect.top) * s };
	}

	canvas.addEventListener('pointermove', (e) => {
		if (e.pointerType !== 'mouse') return;
		const p = local(e.clientX, e.clientY);
		pointer.x = p.x;
		pointer.y = p.y;
		pointer.inside = true;
		kick();
	});
	canvas.addEventListener('pointerleave', () => {
		pointer.inside = false;
		kick();
	});
	canvas.addEventListener('pointerdown', (e) => {
		const p = local(e.clientX, e.clientY);
		if (e.pointerType === 'mouse') {
			if (reduceMotion) return;
			ripples.push({ x: p.x, y: p.y, t: performance.now() });
			if (ripples.length > 4) ripples.shift();
		} else {
			// Touch has no hover: a tap shows the words for a moment.
			touch.x = p.x;
			touch.y = p.y;
			touch.until = performance.now() + TOUCH_MS;
		}
		kick();
	});

	// The cat (cat.ts) reports each step. A paw on the face mixes up a glyph.
	let paw = 0;
	window.addEventListener('cat:step', (e) => {
		if (reduceMotion || !booted || !visible) return;
		const d = (e as CustomEvent<{ x: number; y: number }>).detail;
		paw = 1 - paw;
		const p = local(d.x + (paw ? -5 : 5), d.y + 11);
		const cell = cellAt(Math.floor(p.x / cw), Math.floor(p.y / ch));
		if (!cell) return;
		cell.foot = performance.now() + FOOT_MS;
		cell.footCh = randomGlyph();
		kick();
	});

	// ---- idle life -----------------------------------------------------------

	if (!reduceMotion) {
		const idle = (): boolean => visible && booted && !document.hidden && performance.now() > bootEnd;

		// A blink every 3 to 6.5 s; one in five is a double blink.
		const blinkLater = (ms: number): void => {
			setTimeout(() => {
				if (idle()) {
					blinkAt = performance.now();
					kick();
					if (Math.random() < 0.2) {
						setTimeout(() => {
							blinkAt = performance.now();
							kick();
						}, 300);
					}
				}
				blinkLater(3000 + Math.random() * 3500);
			}, ms);
		};
		blinkLater(2600);

		// One word lights up every 6 to 9 s, while no one hovers.
		const surfaceLater = (ms: number): void => {
			setTimeout(() => {
				if (idle() && !pointer.inside && longWords.length) {
					surf = { occ: longWords[rand(longWords.length)], t: performance.now() };
					kick();
				}
				surfaceLater(6000 + Math.random() * 3000);
			}, ms);
		};
		surfaceLater(4500);

		// Now and then a row glitches; in matrix, a drop runs down a column.
		setInterval(() => {
			if (!idle() || Math.random() < 0.5) return;
			if (style === 'matrix') drops.push({ x: cells[rand(cells.length)].x, t: performance.now() });
			else {
				glitchRow = rand(rows);
				glitchUntil = performance.now() + 140;
			}
			kick();
		}, 3200);
	}

	if ('IntersectionObserver' in window) {
		new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			if (visible) kick();
		}).observe(canvas);
	}

	new ResizeObserver(() => resize()).observe(canvas.parentElement ?? canvas);
	// A move to a screen with another pixel ratio needs new pixels too.
	const watchRatio = (): void => {
		matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`).addEventListener(
			'change',
			() => {
				resize();
				watchRatio();
			},
			{ once: true },
		);
	};
	watchRatio();
	void document.fonts?.ready.then(() => {
		paintLayers();
		draw(performance.now());
	});

	applyStyle();
	resize();
	return { boot, setStyle };
}
