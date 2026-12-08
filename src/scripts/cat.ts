// The page cat: a port of oneko.js, the classic desktop cat that chases the
// mouse pointer.
//
// Attribution: the motion logic and the spriteSets table are adapted from
// https://github.com/adryd325/oneko.js (MIT, © 2022 adryd). The sprite sheets
// in /public/oneko/ come from https://github.com/kyrie25/spicetify-oneko (MIT);
// oneko-pink.gif is a recolour of the classic sheet. Licence texts are in
// /public/oneko/LICENSE.txt.
//
// Motion is oneko's own: a 100 ms tick, 10 px per tick, idle within 48 px,
// an alert beat before it runs, 8 directions and random idle tricks.
// On top of that: it starts asleep on [data-cat-perch], a click pets it,
// a drag carries it, a double-click puts it to sleep, a right-click picks a
// skin, Shift+Z / Shift+X toggle sleep and cycle skins, and a tap on a touch
// screen calls it over. The cat is decoration: the root is aria-hidden and
// only the sprite itself takes the pointer.

export interface CatController {
	setEnabled(on: boolean): void;
	isEnabled(): boolean;
	pet(): void;
	summon(x: number, y: number): void;
	sleep(): void;
	zoomies(ms?: number): void;
	say(text: string, ms?: number): void;
	setSkin(id: string): boolean;
	getSkin(): string;
	skins(): string[];
	toggleSleep(): void;
	destroy(): void;
}

declare global {
	interface Window {
		__cat?: CatController;
	}
}

// Sprite cells in the 256x128 sheet, in units of 32 px (from oneko.js).
const spriteSets = {
	idle: [[-3, -3]],
	alert: [[-7, -3]],
	scratchSelf: [
		[-5, 0],
		[-6, 0],
		[-7, 0],
	],
	scratchWallN: [
		[0, 0],
		[0, -1],
	],
	scratchWallS: [
		[-7, -1],
		[-6, -2],
	],
	scratchWallE: [
		[-2, -2],
		[-2, -3],
	],
	scratchWallW: [
		[-4, 0],
		[-4, -1],
	],
	tired: [[-3, -2]],
	sleeping: [
		[-2, 0],
		[-2, -1],
	],
	N: [
		[-1, -2],
		[-1, -3],
	],
	NE: [
		[0, -2],
		[0, -3],
	],
	E: [
		[-3, 0],
		[-3, -1],
	],
	SE: [
		[-5, -1],
		[-5, -2],
	],
	S: [
		[-6, -3],
		[-7, -2],
	],
	SW: [
		[-5, -3],
		[-6, -1],
	],
	W: [
		[-4, -2],
		[-4, -3],
	],
	NW: [
		[-1, 0],
		[-1, -1],
	],
} as const satisfies Record<string, readonly (readonly [number, number])[]>;

type SpriteName = keyof typeof spriteSets;
type IdleAnim = 'sleeping' | 'scratchSelf' | 'scratchWallN' | 'scratchWallS' | 'scratchWallE' | 'scratchWallW';
type Mode = 'cursor' | 'point' | 'zoomies';
interface Point {
	x: number;
	y: number;
}
interface Target extends Point {
	stop: number;
	speed: number;
}

const SKINS = ['classic', 'dog', 'tora', 'maia', 'vaporwave', 'pink'] as const;
type SkinId = (typeof SKINS)[number];
const isSkin = (v: string | null): v is SkinId => v !== null && (SKINS as readonly string[]).includes(v);
const sheetUrl = (id: SkinId): string => `/oneko/oneko-${id}.gif`;
const isSprite = (v: string): v is SpriteName => Object.prototype.hasOwnProperty.call(spriteSets, v);

const SIZE = 32; // css px per sprite cell
const HALF = SIZE / 2;
const TICK_MS = 100;
const NEKO_SPEED = 10; // px per tick, for chasing, summons and taps alike
const ZOOM_SPEED = 24; // zoomies only: a terminal easter egg
const IDLE_DIST = 48; // closer than this to the cursor: idle
const PET_TICKS = 15;
const PET_BUBBLE_MS = 1200;
const NAP_TRAVEL = 420; // px of mouse travel that ends a sleep() nap
const CLICK_SLOP = 4; // px a click may move before it is a drag
const DOUBLE_CLICK_MS = 320;
const WORDS = ['mrrp', 'prrr', 'mew', ':3', 'meow'];
const KEY_ENABLED = 'cat-enabled';
const KEY_SLEEP = 'cat-sleep';
const KEY_SKIN = 'cat-skin';
const INTERACTIVE =
	'a,button,input,textarea,select,label,summary,video,audio,[role="button"],[role="link"],[contenteditable=""],[contenteditable="true"]';

const CSS = `
.cat-root{position:fixed;left:0;top:0;width:0;height:0;z-index:60;pointer-events:none;user-select:none;-webkit-user-select:none}
.cat-sprite{position:absolute;left:0;top:0;width:${SIZE}px;height:${SIZE}px;background-repeat:no-repeat;image-rendering:pixelated;pointer-events:auto;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent}
.cat-held .cat-sprite{cursor:grabbing}
.cat-fx{position:absolute;pointer-events:none;font-family:var(--mono,monospace);line-height:1;white-space:nowrap;transform:translateX(-50%)}
.cat-heart{font-size:11px;color:var(--accent,#5fd38d);animation:cat-heart 1.1s ease-out forwards}
.cat-bang{font-size:13px;font-weight:700;color:var(--accent,#5fd38d);animation:cat-bang .45s ease-out forwards}
.cat-bubble{position:absolute;left:0;top:0;padding:3px 7px 4px;border-radius:7px;font:11px/1.2 var(--mono,monospace);background:var(--bg-2,#111915);color:var(--fg,#ecf3ee);border:1px solid var(--line,#2a343e);white-space:nowrap;pointer-events:none}
.cat-bubble::after{content:"";position:absolute;left:var(--tail,50%);top:100%;width:6px;height:6px;margin:-3px 0 0 -4px;background:inherit;border:solid var(--line,#2a343e);border-width:0 1px 1px 0;transform:rotate(45deg)}
.cat-bubble.cat-below::after{top:auto;bottom:100%;margin:0 0 -3px -4px;border-width:1px 0 0 1px}
.cat-pop{animation:cat-pop .18s ease-out}
.cat-picker{position:fixed;left:0;top:0;z-index:61;padding:10px;background:var(--bg-2,#111915);border:1px solid var(--line-2,var(--line,#2a343e));border-radius:10px;color:var(--fg,#ecf3ee)}
.cat-picker-title{margin:0 0 8px;font:12px/1.2 var(--mono,monospace);color:inherit}
.cat-picker-grid{display:grid;grid-template-columns:repeat(3,auto);gap:6px}
.cat-skin{display:block;margin:0;padding:3px;background:none;border:1px solid transparent;border-radius:6px;cursor:pointer;line-height:0}
.cat-skin[aria-pressed="true"]{border-color:var(--accent,#5fd38d)}
.cat-skin:focus-visible{outline:1px solid var(--fg,#ecf3ee);outline-offset:1px}
.cat-skin-art{display:block;width:${SIZE * 2}px;height:${SIZE * 2}px;background-repeat:no-repeat;background-size:${SIZE * 16}px ${SIZE * 8}px;background-position:var(--idle);image-rendering:pixelated}
.cat-skin:hover .cat-skin-art,.cat-skin:focus-visible .cat-skin-art{background-position:var(--alert)}
@keyframes cat-heart{0%{opacity:0;transform:translate(-50%,2px) scale(.5)}25%{opacity:1;transform:translate(-50%,-4px) scale(1)}100%{opacity:0;transform:translate(calc(-50% + var(--dx,0px)),-26px) scale(.9)}}
@keyframes cat-bang{0%{opacity:0;transform:translate(-50%,4px) scale(.6)}35%{opacity:1;transform:translate(-50%,-2px) scale(1.15)}100%{opacity:1;transform:translate(-50%,0) scale(1)}}
@keyframes cat-pop{0%{opacity:0;transform:translateY(3px) scale(.92)}100%{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.cat-fx,.cat-pop{animation:none}}
`;

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), Math.max(lo, hi));
const rand = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);

function readStore(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null; // storage blocked
	}
}

function writeStore(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		// storage blocked: the choice lasts for this page only
	}
}

const cell = (name: SpriteName, scale = 1): string => {
	const s = spriteSets[name][0];
	return `${s[0] * SIZE * scale}px ${s[1] * SIZE * scale}px`;
};

export function initCat(opts: { onPet?: () => void } = {}): CatController {
	window.__cat?.destroy();

	const doc = document;
	const root = doc.createElement('div');
	root.className = 'cat-root';
	root.setAttribute('aria-hidden', 'true');
	const el = doc.createElement('div');
	el.className = 'cat-sprite';
	root.appendChild(el);
	const style = doc.createElement('style');
	style.textContent = CSS;
	doc.head.appendChild(style);
	doc.body.appendChild(root);

	const reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
	const touchMq = window.matchMedia('(hover: none), (pointer: coarse)');
	let reduced = reduceMq.matches;

	let enabled = readStore(KEY_ENABLED) !== '0';
	let forceSleep = readStore(KEY_SLEEP) === '1';
	const storedSkin = readStore(KEY_SKIN);
	let skin: SkinId = isSkin(storedSkin) ? storedSkin : 'classic';
	let destroyed = false;

	// ---- oneko state -------------------------------------------------------

	let nekoPosX = 0; // sprite centre, viewport px
	let nekoPosY = 0;
	let frameCount = 0;
	let idleTime = 0;
	let idleAnimation: IdleAnim | null = 'sleeping';
	let idleAnimationFrame = 8; // start past 'tired': already asleep on load
	let grabbing = false;
	let grabStop = true;
	let nudge = false;

	// ---- our additions -----------------------------------------------------

	let perched = false;
	let napUntilMove = true; // the first pointer move (or tap) wakes it
	let napTravel = 0; // > 0: a sleep() nap that ends after this much mouse travel
	let travel = 0;
	let mouse: Point | null = null;
	let mouseFresh = false; // the mouse moved since the last summon, tap or zoomies
	let mode: Mode = 'cursor';
	let point: Point = { x: 0, y: 0 };
	let zoomEnd = 0;
	let zoomTheta = 0;
	let zoomDir = 1;
	let petTicks = 0;

	const vw = (): number => doc.documentElement.clientWidth || window.innerWidth;
	const vh = (): number => doc.documentElement.clientHeight || window.innerHeight;
	const dpr = (): number => window.devicePixelRatio || 1;
	const snap = (v: number): number => Math.round(v * dpr()) / dpr();
	const sleepLocked = (): boolean => forceSleep || napUntilMove || napTravel > 0;

	function setSprite(name: SpriteName, frame: number): void {
		const set: readonly (readonly [number, number])[] = spriteSets[name];
		const s = set[frame % set.length] ?? set[0];
		if (!s) return;
		el.style.backgroundPosition = `${s[0] * SIZE}px ${s[1] * SIZE}px`;
	}

	function resetIdleAnimation(): void {
		idleAnimation = null;
		idleAnimationFrame = 0;
	}

	// ---- position ----------------------------------------------------------

	const perchEl = doc.querySelector<HTMLElement>('[data-cat-perch]');

	function perchSpot(): Point | null {
		if (!perchEl || !perchEl.isConnected) return null;
		const r = perchEl.getBoundingClientRect();
		if (r.width === 0 && r.height === 0) return null;
		return { x: r.left + r.width * 0.82, y: r.top - HALF };
	}

	// Perched, the root is absolute in document space, so the cat scrolls with
	// its perch on the compositor without lagging a frame behind.
	function syncPerch(): boolean {
		const spot = perchSpot();
		if (!spot) return false;
		const origin = root.getBoundingClientRect();
		el.style.left = `${snap(spot.x - HALF - origin.left)}px`;
		el.style.top = `${snap(spot.y - HALF - origin.top)}px`;
		nekoPosX = spot.x;
		nekoPosY = spot.y;
		return true;
	}

	function place(): void {
		el.style.left = `${snap(nekoPosX - HALF)}px`;
		el.style.top = `${snap(nekoPosY - HALF)}px`;
	}

	function goHome(): void {
		perched = false;
		root.style.position = 'fixed';
		nekoPosX = vw() - 24 - HALF;
		nekoPosY = vh() - 24 - HALF;
		place();
	}

	function unperch(): void {
		if (!perched) return;
		const r = el.getBoundingClientRect();
		perched = false;
		root.style.position = 'fixed';
		nekoPosX = r.left + HALF;
		nekoPosY = r.top + HALF;
		place();
	}

	let perchRaf = 0;
	function perchLoop(): void {
		perchRaf = 0;
		if (!perched || destroyed || !enabled || doc.hidden) return;
		if (!syncPerch()) goHome();
		perchRaf = requestAnimationFrame(perchLoop);
	}

	// ---- oneko: idle -------------------------------------------------------

	function idle(): void {
		idleTime += 1;

		// every ~ 20 seconds
		if (idleTime > 10 && Math.floor(Math.random() * 200) === 0 && idleAnimation === null) {
			const avalibleIdleAnimations: IdleAnim[] = reduced ? ['sleeping'] : ['sleeping', 'scratchSelf'];
			if (!reduced) {
				if (nekoPosX < 32) avalibleIdleAnimations.push('scratchWallW');
				if (nekoPosY < 32) avalibleIdleAnimations.push('scratchWallN');
				if (nekoPosX > vw() - 32) avalibleIdleAnimations.push('scratchWallE');
				if (nekoPosY > vh() - 32) avalibleIdleAnimations.push('scratchWallS');
			}
			idleAnimation =
				avalibleIdleAnimations[Math.floor(Math.random() * avalibleIdleAnimations.length)] ?? 'sleeping';
		}

		if (sleepLocked()) idleAnimation = 'sleeping';

		switch (idleAnimation) {
			case 'sleeping':
				if (nudge) {
					nudge = false;
					resetIdleAnimation();
				}
				if (idleAnimationFrame < 8) {
					setSprite('tired', 0);
					break;
				}
				setSprite('sleeping', reduced ? 0 : Math.floor(idleAnimationFrame / 4));
				if (idleAnimationFrame > 192 && !forceSleep && !napUntilMove) {
					napTravel = 0;
					resetIdleAnimation();
				}
				break;
			case 'scratchWallN':
			case 'scratchWallS':
			case 'scratchWallE':
			case 'scratchWallW':
			case 'scratchSelf':
				setSprite(idleAnimation, idleAnimationFrame);
				if (idleAnimationFrame > 9) resetIdleAnimation();
				break;
			default:
				setSprite('idle', 0);
				return;
		}
		idleAnimationFrame += 1;
	}

	// ---- oneko: frame ------------------------------------------------------

	function target(): Target | null {
		if (mode === 'zoomies') {
			const rx = Math.max(40, vw() / 2 - 56);
			const ry = Math.max(40, vh() / 2 - 56);
			return {
				x: vw() / 2 + rx * Math.cos(zoomTheta),
				y: vh() / 2 + ry * Math.sin(zoomTheta),
				stop: 0,
				speed: ZOOM_SPEED,
			};
		}
		if (mode === 'point') return { ...point, stop: 0, speed: NEKO_SPEED };
		if (mouse && mouseFresh) return { ...mouse, stop: IDLE_DIST, speed: NEKO_SPEED };
		return null;
	}

	function frame(): void {
		frameCount += 1;

		if (grabbing) {
			if (grabStop) setSprite('alert', 0);
			return;
		}
		if (petTicks > 0) {
			petTicks -= 1;
			setSprite('idle', 0);
			return;
		}
		if (mode === 'zoomies' && performance.now() >= zoomEnd) {
			mode = 'cursor';
			mouseFresh = false;
		}
		if (napTravel > 0 && travel >= napTravel) napTravel = 0;

		const t = sleepLocked() || pickerOpen ? null : target();
		if (!t) {
			idle();
			return;
		}

		const diffX = nekoPosX - t.x;
		const diffY = nekoPosY - t.y;
		const distance = Math.sqrt(diffX ** 2 + diffY ** 2);

		if ((distance < t.speed || distance < t.stop) && mode !== 'zoomies') {
			if (mode === 'point') {
				mode = 'cursor'; // arrived: stay until the mouse moves again
				mouseFresh = false;
			}
			idle();
			return;
		}
		if (reduced) {
			idle();
			return;
		}

		const wasAsleep = idleAnimation === 'sleeping' && idleAnimationFrame >= 8;
		idleAnimation = null;
		idleAnimationFrame = 0;

		if (idleTime > 1) {
			if (wasAsleep) bang();
			nudge = false;
			setSprite('alert', 0);
			// count down after being alerted before moving
			idleTime = Math.min(idleTime, 7);
			idleTime -= 1;
			return;
		}

		unperch();
		if (distance > 0.001) {
			let direction = diffY / distance > 0.5 ? 'N' : '';
			direction += diffY / distance < -0.5 ? 'S' : '';
			direction += diffX / distance > 0.5 ? 'W' : '';
			direction += diffX / distance < -0.5 ? 'E' : '';
			if (isSprite(direction)) setSprite(direction, frameCount);

			nekoPosX -= (diffX / distance) * t.speed;
			nekoPosY -= (diffY / distance) * t.speed;
		}
		nekoPosX = Math.min(Math.max(16, nekoPosX), vw() - 16);
		nekoPosY = Math.min(Math.max(16, nekoPosY), vh() - 16);
		place();
		// The hero portrait (portrait.ts) leaves paw prints where the cat walks.
		window.dispatchEvent(new CustomEvent('cat:step', { detail: { x: nekoPosX, y: nekoPosY } }));

		if (mode === 'zoomies') {
			const rx = Math.max(40, vw() / 2 - 56);
			const ry = Math.max(40, vh() / 2 - 56);
			zoomTheta += (zoomDir * ZOOM_SPEED) / ((rx + ry) / 2);
		}
	}

	// ---- carrying (oneko's drag, on pointer events) -------------------------

	let press: { id: number; x: number; y: number } | null = null;
	let dragging = false;
	let startX = 0;
	let startY = 0;
	let startNekoX = 0;
	let startNekoY = 0;
	let grabTimer = 0;

	function onSpriteDown(e: PointerEvent): void {
		if (!enabled || e.button !== 0) return;
		if (e.pointerType === 'mouse') e.preventDefault(); // no text selection while dragging
		press = { id: e.pointerId, x: e.clientX, y: e.clientY };
		dragging = false;
		grabbing = true;
		grabStop = true;
		try {
			el.setPointerCapture(e.pointerId);
		} catch {
			// capture can fail for synthetic pointers; the drag still works over the sprite
		}
	}

	function onSpriteMove(e: PointerEvent): void {
		const p = press;
		if (!p || e.pointerId !== p.id) return;
		if (!dragging) {
			if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < CLICK_SLOP) return;
			dragging = true;
			root.classList.add('cat-held');
			closePicker();
			unperch();
			napUntilMove = false;
			startX = p.x;
			startY = p.y;
			startNekoX = nekoPosX;
			startNekoY = nekoPosY;
		}
		const deltaX = e.clientX - startX;
		const deltaY = e.clientY - startY;
		const absDeltaX = Math.abs(deltaX);
		const absDeltaY = Math.abs(deltaY);

		// Scratch in the opposite direction of the drag
		if (absDeltaX > absDeltaY && absDeltaX > 10) {
			setSprite(deltaX > 0 ? 'scratchWallW' : 'scratchWallE', frameCount);
		} else if (absDeltaY > absDeltaX && absDeltaY > 10) {
			setSprite(deltaY > 0 ? 'scratchWallN' : 'scratchWallS', frameCount);
		}

		if (grabStop || absDeltaX > 10 || absDeltaY > 10 || Math.sqrt(deltaX ** 2 + deltaY ** 2) > 10) {
			grabStop = false;
			window.clearTimeout(grabTimer);
			const cx = e.clientX;
			const cy = e.clientY;
			grabTimer = window.setTimeout(() => {
				grabStop = true;
				nudge = false;
				startX = cx;
				startY = cy;
				startNekoX = nekoPosX;
				startNekoY = nekoPosY;
			}, 150);
		}

		nekoPosX = clamp(startNekoX + e.clientX - startX, HALF, vw() - HALF);
		nekoPosY = clamp(startNekoY + e.clientY - startY, HALF, vh() - HALF);
		place();
	}

	function endGrab(): void {
		press = null;
		grabbing = false;
		window.clearTimeout(grabTimer);
		root.classList.remove('cat-held');
	}

	function onSpriteUp(e: PointerEvent): void {
		const p = press;
		if (!p || e.pointerId !== p.id) return;
		const wasDrag = dragging;
		dragging = false;
		endGrab();
		if (wasDrag) {
			nudge = true;
			resetIdleAnimation();
			if (mode !== 'cursor') mode = 'cursor';
			return;
		}
		onSpriteClick();
	}

	function onSpriteCancel(): void {
		if (!press && !grabbing) return;
		dragging = false;
		endGrab();
	}

	let lastClickAt = 0;
	let wokeByClickAt = 0;

	function onSpriteClick(): void {
		const now = performance.now();
		if (forceSleep) {
			setForceSleep(false);
			wokeByClickAt = now;
			return;
		}
		if (now - wokeByClickAt < DOUBLE_CLICK_MS + 80) return; // 2nd half of the double-click that woke it
		if (now - lastClickAt < DOUBLE_CLICK_MS) {
			lastClickAt = 0;
			setForceSleep(true);
			return;
		}
		lastClickAt = now;
		pet();
	}

	// ---- effects -----------------------------------------------------------

	function fx(cls: string, text: string, left: number, top: number, ttl: number, dx = 0): void {
		const s = doc.createElement('span');
		s.className = `cat-fx ${cls}`;
		s.textContent = text;
		s.style.left = `${left}px`;
		s.style.top = `${top}px`;
		if (dx) s.style.setProperty('--dx', `${dx}px`);
		el.appendChild(s);
		window.setTimeout(() => s.remove(), ttl);
	}

	function bang(): void {
		if (!reduced) fx('cat-bang', '!', HALF, -14, 500);
	}

	function hearts(): void {
		if (reduced) return;
		for (let i = 0; i < 3; i++) {
			window.setTimeout(() => {
				if (!destroyed) fx('cat-heart', '♥', HALF + (i - 1) * 7, -4, 1150, rand(-6, 6));
			}, i * 120);
		}
	}

	let bubble: HTMLDivElement | null = null;
	let bubbleTimer = 0;

	function say(text: string, ms = 2000): void {
		if (!enabled || destroyed) return;
		const b = bubble ?? doc.createElement('div');
		bubble = b;
		b.className = 'cat-bubble';
		b.textContent = text;
		el.appendChild(b);
		const bw = b.offsetWidth;
		const bh = b.offsetHeight;
		const box = el.getBoundingClientRect();
		const left = clamp(HALF - bw / 2, 4 - box.left, vw() - 4 - bw - box.left);
		const below = box.top - bh - 8 < 4;
		b.style.left = `${left}px`;
		b.style.top = below ? `${SIZE + 7}px` : `${-bh - 7}px`;
		b.style.setProperty('--tail', `${clamp(HALF - left, 8, bw - 8)}px`);
		b.classList.toggle('cat-below', below);
		if (!reduced) {
			void b.offsetWidth; // restart the pop-in animation
			b.classList.add('cat-pop');
		}
		window.clearTimeout(bubbleTimer);
		bubbleTimer = window.setTimeout(() => b.remove(), ms);
	}

	// ---- skins and the picker ----------------------------------------------

	function applySkin(): void {
		el.style.backgroundImage = `url('${sheetUrl(skin)}')`;
	}

	function setSkin(id: string): boolean {
		if (destroyed || !isSkin(id)) return false;
		skin = id;
		writeStore(KEY_SKIN, id);
		applySkin();
		markPicker();
		return true;
	}

	function cycleSkin(): void {
		const next = SKINS[(SKINS.indexOf(skin) + 1) % SKINS.length] ?? 'classic';
		setSkin(next);
		say(next, 900);
	}

	let picker: HTMLDivElement | null = null;
	let pickerOpen = false;
	const pickerButtons: { id: SkinId; button: HTMLButtonElement }[] = [];

	function markPicker(): void {
		for (const p of pickerButtons) p.button.setAttribute('aria-pressed', String(p.id === skin));
	}

	function buildPicker(): HTMLDivElement {
		const box = doc.createElement('div');
		box.className = 'cat-picker';
		box.setAttribute('role', 'dialog');
		box.setAttribute('aria-label', 'choose a cat');
		const title = doc.createElement('p');
		title.className = 'cat-picker-title';
		title.textContent = 'choose a cat';
		const grid = doc.createElement('div');
		grid.className = 'cat-picker-grid';
		for (const id of SKINS) {
			const button = doc.createElement('button');
			button.type = 'button';
			button.className = 'cat-skin';
			button.title = id;
			button.setAttribute('aria-label', id);
			const art = doc.createElement('span');
			art.className = 'cat-skin-art';
			art.style.backgroundImage = `url('${sheetUrl(id)}')`;
			art.style.setProperty('--idle', cell('idle', 2));
			art.style.setProperty('--alert', cell('alert', 2));
			button.appendChild(art);
			button.addEventListener('click', () => {
				setSkin(id);
				closePicker();
			});
			grid.appendChild(button);
			pickerButtons.push({ id, button });
		}
		box.append(title, grid);
		return box;
	}

	function openPicker(): void {
		if (!enabled || destroyed) return;
		const box = picker ?? buildPicker();
		picker = box;
		markPicker();
		doc.body.appendChild(box);
		pickerOpen = true;
		const r = el.getBoundingClientRect();
		const pw = box.offsetWidth;
		const ph = box.offsetHeight;
		const W = vw();
		const H = vh();
		const right = r.right + 8 + pw <= W - 8;
		box.style.left = `${clamp(right ? r.right + 8 : r.left - 8 - pw, 8, W - pw - 8)}px`;
		box.style.top = `${clamp(r.top + HALF - ph / 2, 8, H - ph - 8)}px`;
	}

	function closePicker(): void {
		if (!pickerOpen) return;
		pickerOpen = false;
		picker?.remove();
	}

	function onContextMenu(e: MouseEvent): void {
		if (!enabled) return;
		e.preventDefault();
		if (pickerOpen) closePicker();
		else openPicker();
	}

	// ---- actions -----------------------------------------------------------

	// oneko's sleep(): toggled by double-click, Shift+Z and the terminal.
	function setForceSleep(on: boolean): void {
		nudge = false;
		resetIdleAnimation();
		forceSleep = on;
		writeStore(KEY_SLEEP, on ? '1' : '0');
		if (on) {
			petTicks = 0;
			mode = 'cursor';
		} else {
			napUntilMove = false;
			napTravel = 0;
			idleTime = Math.max(idleTime, 7);
		}
	}

	function pet(): void {
		if (!enabled || destroyed) return;
		if (forceSleep) {
			setForceSleep(false);
			return;
		}
		napUntilMove = false;
		napTravel = 0;
		nudge = false;
		resetIdleAnimation();
		if (mode === 'zoomies') {
			mode = 'cursor';
			mouseFresh = false;
		}
		petTicks = PET_TICKS;
		setSprite('idle', 0);
		say(WORDS[Math.floor(Math.random() * WORDS.length)] ?? 'mew', PET_BUBBLE_MS);
		hearts();
		opts.onPet?.();
	}

	function goTo(x: number, y: number): void {
		point = { x: clamp(x, HALF, vw() - HALF), y: clamp(y, HALF, vh() - HALF) };
		mode = 'point';
		napUntilMove = false;
		napTravel = 0;
	}

	function summon(x: number, y: number): void {
		if (!enabled || destroyed || forceSleep || reduced) return;
		goTo(x, y);
	}

	function sleepNow(): void {
		if (!enabled || destroyed) return;
		mode = 'cursor';
		mouseFresh = false;
		petTicks = 0;
		travel = 0;
		napTravel = NAP_TRAVEL;
		napUntilMove = false;
		nudge = false;
		idleAnimation = 'sleeping';
		idleAnimationFrame = 8;
		setSprite('sleeping', 0);
	}

	function toggleSleep(): void {
		if (!destroyed) setForceSleep(!forceSleep);
	}

	function zoomies(ms = 3000): void {
		if (!enabled || destroyed || reduced || forceSleep) return;
		const rx = Math.max(40, vw() / 2 - 56);
		const ry = Math.max(40, vh() / 2 - 56);
		zoomDir = Math.random() < 0.5 ? 1 : -1;
		zoomTheta = Math.atan2((nekoPosY - vh() / 2) / ry, (nekoPosX - vw() / 2) / rx) + zoomDir * 0.5;
		zoomEnd = performance.now() + Math.max(0, ms) + 700; // + the alert beat
		mode = 'zoomies';
		napUntilMove = false;
		napTravel = 0;
		petTicks = 0;
	}

	// ---- events ------------------------------------------------------------

	function onPointerMove(e: PointerEvent): void {
		if (!enabled || e.pointerType === 'touch' || touchMq.matches) return;
		const nx = e.clientX;
		const ny = e.clientY;
		if (mouse) travel += Math.hypot(nx - mouse.x, ny - mouse.y);
		mouse = { x: nx, y: ny };
		mouseFresh = true;
		if (napUntilMove && !forceSleep) {
			napUntilMove = false;
			nudge = true; // wake up: run if the mouse is far, else blink awake and sit
			idleTime = Math.max(idleTime, 7);
		}
	}

	let tap: { x: number; y: number; t: number } | null = null;

	function onPointerDown(e: PointerEvent): void {
		if (pickerOpen && picker && e.target instanceof Node && !picker.contains(e.target) && e.target !== el) {
			closePicker();
		}
		tap = e.pointerType === 'touch' && e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
	}

	function onPointerUp(e: PointerEvent): void {
		const start = tap;
		tap = null;
		if (!enabled || !start || e.pointerType !== 'touch' || reduced || forceSleep) return;
		if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) return;
		if (performance.now() - start.t > 600) return;
		const t = e.target;
		if (t instanceof Element && (el.contains(t) || t.closest(INTERACTIVE) || picker?.contains(t))) return;
		goTo(e.clientX, e.clientY);
	}

	function onPointerCancel(): void {
		tap = null;
	}

	function onKey(e: KeyboardEvent): void {
		if (e.key === 'Escape' && pickerOpen) {
			closePicker();
			return;
		}
		if (!enabled || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
		const t = e.target;
		if (t instanceof HTMLElement && (t.isContentEditable || t.closest('input,textarea,select'))) return;
		if (e.code === 'KeyX') cycleSkin();
		else if (e.code === 'KeyZ') toggleSleep();
	}

	function onResize(): void {
		if (perched) {
			if (!syncPerch()) goHome();
		} else {
			nekoPosX = Math.min(Math.max(16, nekoPosX), vw() - 16);
			nekoPosY = Math.min(Math.max(16, nekoPosY), vh() - 16);
			place();
		}
		closePicker();
	}

	function onVisibility(): void {
		if (doc.hidden) stop();
		else start();
	}

	function onReduceChange(): void {
		reduced = reduceMq.matches;
		if (reduced && mode !== 'cursor') mode = 'cursor';
	}

	// ---- loop --------------------------------------------------------------

	let interval = 0;

	function start(): void {
		if (interval || !enabled || destroyed || doc.hidden) return;
		interval = window.setInterval(frame, TICK_MS);
		if (perched && !perchRaf) perchRaf = requestAnimationFrame(perchLoop);
	}

	function stop(): void {
		if (interval) window.clearInterval(interval);
		interval = 0;
		if (perchRaf) cancelAnimationFrame(perchRaf);
		perchRaf = 0;
	}

	function setEnabled(on: boolean): void {
		if (destroyed) return;
		enabled = on;
		writeStore(KEY_ENABLED, on ? '1' : '0');
		root.style.display = on ? '' : 'none';
		if (on) {
			start();
		} else {
			stop();
			bubble?.remove();
			closePicker();
			onSpriteCancel();
		}
	}

	function destroy(): void {
		if (destroyed) return;
		destroyed = true;
		stop();
		window.clearTimeout(bubbleTimer);
		window.clearTimeout(grabTimer);
		window.removeEventListener('pointermove', onPointerMove);
		window.removeEventListener('pointerdown', onPointerDown, true);
		window.removeEventListener('pointerup', onPointerUp);
		window.removeEventListener('pointercancel', onPointerCancel);
		window.removeEventListener('keydown', onKey);
		window.removeEventListener('resize', onResize);
		doc.removeEventListener('visibilitychange', onVisibility);
		reduceMq.removeEventListener('change', onReduceChange);
		picker?.remove();
		root.remove();
		style.remove();
		if (window.__cat === controller) delete window.__cat;
	}

	// ---- boot --------------------------------------------------------------

	applySkin();
	setSprite('sleeping', 0);
	if (perchSpot()) {
		perched = true;
		root.style.position = 'absolute';
		syncPerch();
	} else {
		goHome();
	}
	root.style.display = enabled ? '' : 'none';

	el.addEventListener('pointerdown', onSpriteDown);
	el.addEventListener('pointermove', onSpriteMove);
	el.addEventListener('pointerup', onSpriteUp);
	el.addEventListener('pointercancel', onSpriteCancel);
	el.addEventListener('lostpointercapture', onSpriteCancel);
	el.addEventListener('contextmenu', onContextMenu);
	window.addEventListener('pointermove', onPointerMove, { passive: true });
	window.addEventListener('pointerdown', onPointerDown, true);
	window.addEventListener('pointerup', onPointerUp, { passive: true });
	window.addEventListener('pointercancel', onPointerCancel, { passive: true });
	window.addEventListener('keydown', onKey);
	window.addEventListener('resize', onResize);
	doc.addEventListener('visibilitychange', onVisibility);
	reduceMq.addEventListener('change', onReduceChange);

	const controller: CatController = {
		setEnabled,
		isEnabled: () => enabled,
		pet,
		summon,
		sleep: sleepNow,
		zoomies,
		say,
		setSkin,
		getSkin: () => skin,
		skins: () => [...SKINS],
		toggleSleep,
		destroy,
	};
	window.__cat = controller;
	start();
	return controller;
}
