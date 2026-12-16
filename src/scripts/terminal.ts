// The prompt under the fastfetch output is a small working shell.
// History (up/down), tab completion, and a handful of commands that read the
// same data as the page. It only navigates and toggles: nothing here is a game.

import { person, links, experience, research, community, memberships, bio, openSource, talks } from '../data/profile';
import { projects } from '../data/projects';
import {
	ACCENTS,
	type Accent,
	copyEmail,
	getCat,
	getTheme,
	setAccent,
	setTheme,
	toggleCat,
	toast,
} from './site';
import { sound } from './sound';
import { PORTRAIT_STYLES, type PortraitStyle } from './portrait';

type Out = string | { html: string };

interface Command {
	desc: string;
	args?: string[];
	hidden?: boolean;
	run: (args: string[]) => Out[] | void | Promise<Out[] | void>;
}

const esc = (s: string) =>
	s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const SECTIONS = ['about', 'experience', 'opensource', 'projects', 'research', 'community', 'credentials', 'stack', 'activity', 'contact'];

const FILES: Record<string, () => Out[]> = {
	'about.txt': () => bio.long.map((p) => p.replace(/\*\*/g, '')),
	'experience.log': () =>
		experience.map((e) => `${e.start.padEnd(9)}→ ${e.end.padEnd(9)} ${e.role} @ ${e.org}`),
	'projects.md': () => projects.map((p) => `- ${p.title}: ${p.tagline}`),
	'opensource.log': () => openSource.map((c) => `${c.merged.padEnd(9)} merged  ${c.repo}#${c.pr}  ${c.title}`),
	'research.bib': () => research.map((r) => `@article{ ${r.title} (${[r.status, ...r.meta].join(', ')}) }`),
	'talks.txt': () => talks.map((t) => `${t.date}  "${t.title}", ${t.event}`),
	'community.txt': () => community.map((c) => `${c.start} → ${c.end}  ${c.role}, ${c.org}`),
	'memberships.txt': () => memberships.map((m) => `${m.name}, ${m.meta}`),
	'contact.sh': () => [`#!/bin/sh`, `xdg-open "mailto:${person.email}"`, `# or just type: email`],
	'.secrets': () => ['the cat ate them.'],
};

function link(href: string, label: string): string {
	const ext = href.startsWith('http');
	return `<a class="t-link" href="${esc(href)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(label)}</a>`;
}

function goTo(id: string): boolean {
	const el = document.getElementById(id);
	if (!el) return false;
	el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
	return true;
}

export interface TerminalHooks {
	/** Run fastfetch again, in a portrait style (natural when left out). */
	reboot: (style?: PortraitStyle) => void;
}

const isStyle = (s: string): s is PortraitStyle => (PORTRAIT_STYLES as readonly string[]).includes(s);
const STYLE_LIST = `${PORTRAIT_STYLES.slice(0, -1).join(', ')} or ${PORTRAIT_STYLES[PORTRAIT_STYLES.length - 1]}`;

export function initTerminal(form: HTMLFormElement, input: HTMLInputElement, log: HTMLElement, hooks: TerminalHooks) {
	const history: string[] = [];
	let hIndex = 0;

	const commands: Record<string, Command> = {
		help: {
			desc: 'list commands',
			run: () => [
				{
					html: Object.entries(commands)
						.filter(([, c]) => !c.hidden)
						.map(([name, c]) => `<span class="t-cmd">${name.padEnd(11)}</span><span class="t-dim">${esc(c.desc)}</span>`)
						.join('\n'),
				},
				{ html: '<span class="t-dim">tab completes · ↑ ↓ history · esc leaves</span>' },
			],
		},
		whoami: {
			desc: 'who is this',
			run: () => [`${person.name}: ${person.role}, PyTorch Ambassador. ${person.location}.`],
		},
		ls: {
			desc: 'list files',
			run: () => [
				{
					html: Object.keys(FILES)
						.filter((f) => !f.startsWith('.'))
						.map((f) => `<span class="t-file">${f}</span>`)
						.join('  '),
				},
			],
		},
		cat: {
			desc: 'read a file, or call the cat',
			args: Object.keys(FILES),
			run: (args) => {
				if (!args.length) {
					const cat = getCat();
					if (!cat) return ['no cat on this page.'];
					if (!cat.isEnabled()) toggleCat();
					const r = input.getBoundingClientRect();
					cat.summon(Math.min(innerWidth - 40, r.left + 60), r.top - 10);
					return ['the cat is coming.'];
				}
				const f = FILES[args[0]];
				if (!f) return [`cat: ${args[0]}: no such file. try ls`];
				return f();
			},
		},
		open: {
			desc: 'go to a section',
			args: SECTIONS,
			run: (args) => {
				const id = args[0];
				if (!id) return [`usage: open <${SECTIONS.join('|')}>`];
				return goTo(id) ? [`→ ${id}`] : [`open: ${id}: no such section`];
			},
		},
		cd: { desc: 'same as open', args: SECTIONS, hidden: true, run: (a) => commands.open.run(a) },
		projects: {
			desc: 'list projects',
			run: () => [
				{
					html: projects
						.map((p) => {
							const href = p.links.code ?? p.links.live;
							const name = href ? link(href, p.title) : esc(p.title);
							return `${name}<span class="t-dim"> · ${esc(p.tags.slice(0, 3).join(', '))}</span>`;
						})
						.join('\n'),
				},
			],
		},
		experience: {
			desc: 'where i worked',
			run: () => commands.cat.run(['experience.log']),
		},
		email: {
			desc: 'copy my email',
			run: async () => {
				await copyEmail();
				return [{ html: `copied. or ${link(links.email, person.email)}` }];
			},
		},
		github: { desc: 'open github', run: () => (window.open(links.github, '_blank', 'noopener'), ['opening github…']) },
		linkedin: { desc: 'open linkedin', run: () => (window.open(links.linkedin, '_blank', 'noopener'), ['opening linkedin…']) },
		theme: {
			desc: 'dark | light',
			args: ['dark', 'light'],
			run: (args) => {
				const want = args[0];
				if (want === 'dark' || want === 'light') setTheme(want);
				else setTheme(getTheme() === 'dark' ? 'light' : 'dark');
				return [`theme: ${getTheme()}`];
			},
		},
		accent: {
			desc: 'change the accent color',
			args: [...ACCENTS],
			run: (args) => {
				const a = args[0] as Accent;
				if (!ACCENTS.includes(a)) return [`accent: pick one of ${ACCENTS.join(', ')}`];
				setAccent(a);
				return [{ html: `accent: <span class="t-accent">${a}</span>` }];
			},
		},
		pet: {
			desc: 'pet the cat',
			run: () => {
				const cat = getCat();
				if (!cat || !cat.isEnabled()) return ['no cat here. type cat to call it.'];
				cat.pet();
				return ['prrr.'];
			},
		},
		skin: {
			desc: 'change the cat skin',
			args: ['classic', 'dog', 'tora', 'maia', 'vaporwave', 'pink'],
			run: (args) => {
				const cat = getCat();
				if (!cat) return ['no cat on this page.'];
				if (!args[0]) return [`skin: ${cat.getSkin()}. pick one of ${cat.skins().join(', ')}`];
				if (!cat.isEnabled()) toggleCat();
				return cat.setSkin(args[0]) ? [`skin: ${args[0]}`] : [`skin: pick one of ${cat.skins().join(', ')}`];
			},
		},
		sleep: {
			desc: 'put the cat to sleep, or wake it',
			run: () => {
				const cat = getCat();
				if (!cat || !cat.isEnabled()) return ['no cat here. type cat to call it.'];
				cat.toggleSleep();
				return ['zzz… (run sleep again to wake it)'];
			},
		},
		zoomies: {
			desc: 'give the cat zoomies',
			hidden: true,
			run: () => {
				const cat = getCat();
				if (!cat || !cat.isEnabled()) return ['no cat here. type cat to call it.'];
				cat.zoomies(3500);
				return ['!!!'];
			},
		},
		fastfetch: {
			desc: 'run it again. try --style matrix',
			args: ['--style', ...PORTRAIT_STYLES],
			run: (args) => {
				// fastfetch [--style NAME | --style=NAME]
				let style: string | undefined;
				for (let i = 0; i < args.length; i++) {
					const a = args[i];
					if (a === '--style' || a === '-s') style = args[++i] ?? '';
					else if (a.startsWith('--style=')) style = a.slice(8);
					else return [`fastfetch: unknown option ${a}. usage: fastfetch [--style ${PORTRAIT_STYLES.join('|')}]`];
				}
				if (style === undefined) return (hooks.reboot(), []);
				if (!isStyle(style)) return [`fastfetch: pick a style: ${STYLE_LIST}`];
				hooks.reboot(style);
				return [];
			},
		},
		style: {
			desc: 'same as fastfetch --style',
			hidden: true,
			args: [...PORTRAIT_STYLES],
			run: (args) => (args[0] ? commands.fastfetch.run(['--style', args[0]]) : [`style: pick one of ${STYLE_LIST}`]),
		},
		neofetch: { desc: 'same as fastfetch', hidden: true, run: () => (hooks.reboot(), ['neofetch is archived. fastfetch it is.']) },
		date: {
			desc: 'time in kampala',
			run: () => [
				new Intl.DateTimeFormat('en-GB', {
					dateStyle: 'full',
					timeStyle: 'short',
					timeZone: person.timezone,
				}).format(new Date()) + ' (EAT)',
			],
		},
		echo: { desc: 'print text', hidden: true, run: (a) => [a.join(' ')] },
		history: { desc: 'past commands', hidden: true, run: () => history.map((h, i) => `${String(i + 1).padStart(3)}  ${h}`) },
		sudo: {
			desc: 'try it',
			hidden: true,
			run: (a) =>
				a.join(' ') === 'hire pacifique'
					? (window.open(links.email + '?subject=Let%27s%20work%20together', '_self'), ['permission granted. opening mail…'])
					: ['nice try. this incident will be reported to the cat.'],
		},
		rm: { desc: '', hidden: true, run: () => ['rm: the cat is sitting on the filesystem. permission denied.'] },
		exit: { desc: '', hidden: true, run: () => (input.blur(), ['logout']) },
		clear: { desc: 'clear the screen', run: () => void (log.innerHTML = '') },
	};

	function print(lines: Out[]): void {
		for (const line of lines) {
			const p = document.createElement('div');
			p.className = 't-out';
			if (typeof line === 'string') p.textContent = line;
			else p.innerHTML = line.html;
			log.appendChild(p);
		}
		while (log.childElementCount > 160) log.firstElementChild?.remove();
		log.scrollTop = log.scrollHeight;
	}

	function echo(cmd: string): void {
		const p = document.createElement('div');
		p.className = 't-echo';
		p.innerHTML = `<span class="t-user">${esc(person.userHost)}</span><span class="t-dim">:</span><span class="t-path">~</span><span class="t-dim">$</span> ${esc(cmd)}`;
		log.appendChild(p);
	}

	async function run(raw: string): Promise<void> {
		const line = raw.trim();
		echo(line);
		if (!line) return;
		history.push(line);
		hIndex = history.length;
		const [name, ...args] = line.split(/\s+/);
		const cmd = commands[name.toLowerCase()];
		if (!cmd) {
			print([{ html: `${esc(name)}: command not found. try <span class="t-cmd">help</span>` }]);
			return;
		}
		const out = await cmd.run(args);
		if (out) print(out);
		sound.ok();
	}

	form.addEventListener('submit', (e) => {
		e.preventDefault();
		const value = input.value;
		input.value = '';
		void run(value);
	});

	input.addEventListener('keydown', (e) => {
		if (e.key === 'ArrowUp') {
			e.preventDefault();
			if (hIndex > 0) input.value = history[--hIndex] ?? '';
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			hIndex = Math.min(history.length, hIndex + 1);
			input.value = history[hIndex] ?? '';
		} else if (e.key === 'Tab') {
			e.preventDefault();
			complete();
		} else if (e.key === 'Escape') {
			input.blur();
		} else if (e.key === 'l' && e.ctrlKey) {
			e.preventDefault();
			log.innerHTML = '';
		} else if (e.key.length === 1) {
			sound.key();
		}
	});

	function complete(): void {
		const value = input.value;
		const parts = value.split(/\s+/);
		if (parts.length <= 1) {
			const hits = Object.keys(commands).filter((c) => c.startsWith(parts[0]) && !commands[c].hidden);
			if (hits.length === 1) input.value = hits[0] + ' ';
			else if (hits.length > 1) print([{ html: `<span class="t-dim">${hits.join('  ')}</span>` }]);
			return;
		}
		const cmd = commands[parts[0]];
		const last = parts[parts.length - 1];
		const hits = (cmd?.args ?? []).filter((a) => a.startsWith(last));
		if (hits.length === 1) {
			parts[parts.length - 1] = hits[0];
			input.value = parts.join(' ');
		} else if (hits.length > 1) print([{ html: `<span class="t-dim">${hits.join('  ')}</span>` }]);
	}

	return {
		focus() {
			const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
			form.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
			input.focus({ preventScroll: true });
		},
		toast,
	};
}
