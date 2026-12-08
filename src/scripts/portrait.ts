// Live ASCII portrait: the fastfetch face drawn glyph by glyph on a canvas.
//  - boot: rows decode from random glyphs, top to bottom
//  - every cell sits on a soft fill of its own colour: glyph density alone
//    has too little range at 5 px to show a face, the fill carries the tones
//  - hover: glyphs near the pointer bulge away and light up
//  - click: a ripple of scrambled glyphs runs out from the click point
//  - idle: once in a while one row glitches for a moment
// The loop only runs while something moves, and stops off screen.

import data from '../data/portrait.json';

interface Cell {
	x: number;
	y: number;
	ch: string;
	r: number;
	g: number;
	b: number;
	/** Boot: time (ms) at which this cell starts to decode. */
	t0: number;
}

interface Ripple {
	x: number;
	y: number;
	t: number;
}

const BOOT_ROW_MS = 22;
const DECODE_MS = 260;
const RIPPLE_SPEED = 0.32; // px per ms
const RIPPLE_WIDTH = 16;
const LENS_RADIUS = 46;
/** Opacity of the colour fill under each glyph. */
const FILL = 0.45;
/** Hover and ripple light glyphs toward this. */
const LIGHT = { r: 240, g: 248, b: 242 };

export interface Portrait {
	boot(): void;
}

export function initPortrait(canvas: HTMLCanvasElement): Portrait {
	const ctx = canvas.getContext('2d');
	if (!ctx) return { boot() {} };
	const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const ramp = Array.from(data.ramp);
	const cols = data.cols;
	const rows = data.rows;

	const cells: Cell[] = [];
	data.lines.forEach((line, y) => {
		Array.from(line).forEach((ch, x) => {
			if (ch === ' ') return;
			const hex = data.colors[y].slice(x * 6, x * 6 + 6);
			cells.push({
				x,
				y,
				ch,
				r: parseInt(hex.slice(0, 2), 16),
				g: parseInt(hex.slice(2, 4), 16),
				b: parseInt(hex.slice(4, 6), 16),
				t0: 0,
			});
		});
	});

	// The fill layer: one pixel per cell, in the cell's colour.
	const fillLayer = document.createElement('canvas');
	fillLayer.width = cols;
	fillLayer.height = rows;
	const fctx = fillLayer.getContext('2d');
	if (fctx) {
		const img = fctx.createImageData(cols, rows);
		for (const cell of cells) {
			const i = (cell.y * cols + cell.x) * 4;
			img.data[i] = cell.r;
			img.data[i + 1] = cell.g;
			img.data[i + 2] = cell.b;
			img.data[i + 3] = 255;
		}
		fctx.putImageData(img, 0, 0);
	}

	let cw = 5;
	let chh = 10;
	let dpr = 1;
	let bootStart = -1e9;
	let bootEnd = -1e9;
	const pointer = { x: -999, y: -999, inside: false };
	const ripples: Ripple[] = [];
	let glitchRow = -1;
	let glitchUntil = 0;
	let running = false;
	let visible = true;
	// Blank until boot() runs, so the face appears when "fastfetch" is typed.
	let booted = reduceMotion;
	const accent = LIGHT;

	function resize(): void {
		const width = canvas.parentElement?.clientWidth ?? 300;
		cw = Math.min(5.4, width / cols);
		chh = cw * data.aspect;
		dpr = Math.min(2, window.devicePixelRatio || 1);
		canvas.style.width = `${cw * cols}px`;
		canvas.style.height = `${chh * rows}px`;
		canvas.width = Math.round(cw * cols * dpr);
		canvas.height = Math.round(chh * rows * dpr);
		ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx!.font = `${(cw / 0.6).toFixed(2)}px "JetBrains Mono", ui-monospace, monospace`;
		ctx!.textAlign = 'center';
		ctx!.textBaseline = 'middle';
		draw(performance.now());
	}

	const rand = (n: number) => Math.floor(Math.random() * n);
	const smooth = (t: number) => t * t * (3 - 2 * t);

	function draw(now: number): boolean {
		const c = ctx!;
		c.clearRect(0, 0, cw * cols, chh * rows);
		if (!booted) return false;
		let busy = false;
		const booting = now < bootEnd;
		if (booting) busy = true;

		// Drop finished ripples.
		const maxR = Math.hypot(cw * cols, chh * rows);
		for (let i = ripples.length - 1; i >= 0; i--) {
			if ((now - ripples[i].t) * RIPPLE_SPEED > maxR + RIPPLE_WIDTH) ripples.splice(i, 1);
		}
		if (ripples.length) busy = true;
		const glitching = now < glitchUntil;
		if (glitching) busy = true;

		// Fill layer first: one pixel per cell, scaled up without smoothing.
		// While booting, only the rows that have started to decode show.
		const shown = booting ? Math.max(0, Math.min(rows, Math.floor((now - bootStart) / BOOT_ROW_MS) - 4)) : rows;
		if (fillLayer && shown > 0) {
			c.imageSmoothingEnabled = false;
			c.globalAlpha = FILL;
			c.drawImage(fillLayer, 0, 0, cols, shown, 0, 0, cols * cw, shown * chh);
			c.globalAlpha = 1;
		}

		for (const cell of cells) {
			let ch = cell.ch;
			let px = (cell.x + 0.5) * cw;
			let py = (cell.y + 0.5) * chh;
			let mix = 0;

			if (booting) {
				const t = now - bootStart - cell.t0;
				if (t < 0) continue;
				if (t < DECODE_MS) {
					ch = ramp[rand(ramp.length)];
					mix = 0.6 * (1 - t / DECODE_MS);
				}
			}

			if (pointer.inside) {
				const dx = px - pointer.x;
				const dy = py - pointer.y;
				const d = Math.hypot(dx, dy);
				if (d < LENS_RADIUS) {
					const k = smooth(1 - d / LENS_RADIUS);
					const push = k * 7;
					px += (dx / (d || 1)) * push;
					py += (dy / (d || 1)) * push;
					mix = Math.max(mix, k * 0.85);
					if (k > 0.7 && Math.random() < 0.25) ch = ramp[rand(ramp.length)];
				}
			}

			for (const rp of ripples) {
				const radius = (now - rp.t) * RIPPLE_SPEED;
				const d = Math.hypot(px - rp.x, py - rp.y);
				const off = Math.abs(d - radius);
				if (off < RIPPLE_WIDTH) {
					const k = 1 - off / RIPPLE_WIDTH;
					mix = Math.max(mix, k * 0.9);
					if (Math.random() < k * 0.8) ch = ramp[rand(ramp.length)];
				}
			}

			if (glitching && cell.y === glitchRow) {
				ch = ramp[rand(ramp.length)];
				px += 3;
				mix = Math.max(mix, 0.5);
			}

			const r = Math.round(cell.r + (accent.r - cell.r) * mix);
			const g = Math.round(cell.g + (accent.g - cell.g) * mix);
			const b = Math.round(cell.b + (accent.b - cell.b) * mix);
			c.fillStyle = `rgb(${r},${g},${b})`;
			c.fillText(ch, px, py);
		}
		return busy || pointer.inside;
	}

	function frame(now: number): void {
		if (!visible) {
			running = false;
			return;
		}
		const more = draw(now);
		if (more) requestAnimationFrame(frame);
		else running = false;
	}

	function kick(): void {
		if (running || reduceMotion) return;
		running = true;
		requestAnimationFrame(frame);
	}

	function boot(): void {
		booted = true;
		if (reduceMotion) {
			bootEnd = -1e9;
			draw(performance.now());
			return;
		}
		for (const cell of cells) cell.t0 = cell.y * BOOT_ROW_MS + Math.random() * 140;
		bootStart = performance.now();
		bootEnd = bootStart + rows * BOOT_ROW_MS + 140 + DECODE_MS;
		kick();
	}

	function local(e: PointerEvent): { x: number; y: number } {
		const rect = canvas.getBoundingClientRect();
		return { x: e.clientX - rect.left, y: e.clientY - rect.top };
	}

	canvas.addEventListener('pointermove', (e) => {
		if (e.pointerType !== 'mouse') return;
		const p = local(e);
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
		const p = local(e);
		ripples.push({ x: p.x, y: p.y, t: performance.now() });
		if (ripples.length > 4) ripples.shift();
		kick();
	});

	// Idle glitch: one random row, now and then, while on screen.
	if (!reduceMotion) {
		setInterval(() => {
			if (!visible || document.hidden || Math.random() < 0.4) return;
			glitchRow = rand(rows);
			glitchUntil = performance.now() + 140;
			kick();
		}, 3800);
	}

	if ('IntersectionObserver' in window) {
		new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			if (visible) kick();
		}).observe(canvas);
	}

	new ResizeObserver(() => resize()).observe(canvas.parentElement ?? canvas);

	resize();
	return { boot };
}
