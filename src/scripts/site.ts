// Page-wide behavior: theme and accent, toast, copy email, reveal on
// scroll, scroll progress, dock (scroll spy + toggles), keyboard shortcuts,
// clocks, and the cat. Other scripts import the helpers from here.

import { sound } from './sound';
import type { CatController } from './cat';

export const ACCENTS = ['green', 'mint', 'emerald', 'lime', 'sage', 'forest'] as const;
export type Accent = (typeof ACCENTS)[number];

const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function store(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		/* storage blocked: the choice lasts for this visit only */
	}
}

/* ---------------- theme + accent ---------------- */

export function getTheme(): 'light' | 'dark' {
	return root.dataset.theme === 'light' ? 'light' : 'dark';
}

export function setTheme(theme: 'light' | 'dark'): void {
	root.dataset.theme = theme;
	store('theme', theme);
	window.dispatchEvent(new CustomEvent('theme-change', { detail: theme }));
	window.dispatchEvent(new CustomEvent('accent-change'));
}

export function toggleTheme(): void {
	setTheme(getTheme() === 'dark' ? 'light' : 'dark');
}

export function getAccent(): Accent {
	const a = root.dataset.accent as Accent | undefined;
	return a && ACCENTS.includes(a) ? a : 'green';
}

export function setAccent(accent: Accent): void {
	if (accent === 'green') delete root.dataset.accent;
	else root.dataset.accent = accent;
	store('accent', accent);
	document.querySelectorAll<HTMLElement>('[data-accent-pick]').forEach((el) => {
		el.setAttribute('aria-checked', String(el.dataset.accentPick === accent));
	});
	window.dispatchEvent(new CustomEvent('accent-change', { detail: accent }));
}

/* ---------------- toast + clipboard ---------------- */

let toastTimer = 0;
export function toast(message: string): void {
	const el = document.getElementById('toast');
	if (!el) return;
	el.textContent = message;
	el.classList.add('show');
	clearTimeout(toastTimer);
	toastTimer = window.setTimeout(() => el.classList.remove('show'), 1800);
}

export const EMAIL = 'pacymugisho@gmail.com';

export async function copyEmail(): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(EMAIL);
		toast('email copied to clipboard');
		sound.ok();
		return true;
	} catch {
		toast(EMAIL);
		return false;
	}
}

/* ---------------- cat ---------------- */

let cat: CatController | null = null;
export function getCat(): CatController | null {
	return cat;
}

function syncCatButton(): void {
	const btn = document.querySelector<HTMLElement>('[data-action="cat"]');
	btn?.setAttribute('aria-pressed', String(cat?.isEnabled() ?? false));
}

async function startCat(): Promise<void> {
	try {
		const mod = await import('./cat');
		cat = mod.initCat({ onPet: () => sound.meow() });
	} catch (err) {
		console.warn('cat failed to start', err);
	}
	syncCatButton();
}

export function toggleCat(): void {
	if (!cat) return;
	cat.setEnabled(!cat.isEnabled());
	syncCatButton();
	toast(cat.isEnabled() ? 'the cat is back' : 'the cat went for a nap');
}

/* ---------------- terminal focus (Hero registers the real one) ---------------- */

let focusTerminal: () => void = () => {
	document.getElementById('top')?.scrollIntoView();
};
export function registerTerminal(fn: () => void): void {
	focusTerminal = fn;
}

/* ---------------- init ---------------- */

export function initSite(): void {
	// Accent swatches, wherever they are.
	document.querySelectorAll<HTMLElement>('[data-accent-pick]').forEach((el) => {
		el.setAttribute('aria-checked', String(el.dataset.accentPick === getAccent()));
		el.addEventListener('click', () => {
			setAccent(el.dataset.accentPick as Accent);
			sound.click();
		});
	});

	// Copy-email buttons.
	document.querySelectorAll<HTMLElement>('[data-copy-email]').forEach((el) => {
		el.addEventListener('click', () => void copyEmail());
	});

	// Dock actions.
	const soundBtn = document.querySelector<HTMLElement>('[data-action="sound"]');
	soundBtn?.setAttribute('aria-pressed', String(sound.isEnabled()));
	document.querySelectorAll<HTMLElement>('[data-action]').forEach((el) => {
		el.addEventListener('click', () => {
			const action = el.dataset.action;
			if (action === 'theme') toggleTheme();
			else if (action === 'cat') toggleCat();
			else if (action === 'terminal') focusTerminal();
			else if (action === 'sound') {
				sound.setEnabled(!sound.isEnabled());
				el.setAttribute('aria-pressed', String(sound.isEnabled()));
				toast(sound.isEnabled() ? 'sound on' : 'sound off');
			}
			if (action !== 'sound') sound.click();
		});
	});

	// Keyboard shortcuts, ignored while typing in a field.
	document.addEventListener('keydown', (e) => {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		const t = e.target as HTMLElement | null;
		if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
		if (e.key === '/') {
			e.preventDefault();
			focusTerminal();
		} else if (e.key === 't') {
			toggleTheme();
		} else if (e.key === 'c') {
			toggleCat();
		}
	});

	// Reveal on scroll.
	const reveals = document.querySelectorAll<HTMLElement>('.reveal');
	if ('IntersectionObserver' in window && !reduceMotion) {
		root.classList.add('reveal-on');
		const io = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.isIntersecting) {
						entry.target.classList.add('in');
						io.unobserve(entry.target);
					}
				}
			},
			{ rootMargin: '0px 0px -8% 0px', threshold: 0.05 }
		);
		reveals.forEach((el) => io.observe(el));
	} else {
		reveals.forEach((el) => el.classList.add('in'));
	}

	// Scroll progress bar + dock scroll spy.
	const bar = document.getElementById('progress-bar');
	const dockLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.dock-item[data-section]'));
	const spied = dockLinks
		.map((a) => document.getElementById(a.dataset.section ?? ''))
		.filter((s): s is HTMLElement => s !== null);
	let ticking = false;
	const onScroll = () => {
		if (ticking) return;
		ticking = true;
		requestAnimationFrame(() => {
			ticking = false;
			const max = document.documentElement.scrollHeight - innerHeight;
			if (bar) bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
			// The active section is the last one whose top passed 40% of the viewport.
			let current = '';
			for (const s of spied) {
				if (s.getBoundingClientRect().top < innerHeight * 0.4) current = s.id;
			}
			if (max > 0 && scrollY >= max - 4 && spied.length) current = spied[spied.length - 1].id;
			for (const a of dockLinks) {
				const on = a.dataset.section === current;
				a.classList.toggle('is-active', on);
				if (on) a.setAttribute('aria-current', 'true');
				else a.removeAttribute('aria-current');
			}
		});
	};
	addEventListener('scroll', onScroll, { passive: true });
	addEventListener('resize', onScroll);
	onScroll();

	// Live clocks: <time data-clock> shows the current time in Kampala.
	const clocks = document.querySelectorAll<HTMLElement>('[data-clock]');
	if (clocks.length) {
		const fmt = new Intl.DateTimeFormat('en-GB', {
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'Africa/Kampala',
		});
		const tick = () => {
			const now = fmt.format(new Date());
			clocks.forEach((c) => (c.textContent = now));
		};
		tick();
		setInterval(tick, 15_000);
	}

	void startCat();
}
