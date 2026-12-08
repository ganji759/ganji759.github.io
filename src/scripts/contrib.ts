// GitHub activity data: contributions per day and the days a public repo
// was created. Used twice: at build time (Activity.astro renders the first
// paint) and in the browser (the page refreshes so it never goes stale
// between deploys). Both sources allow browser requests:
//  - github-contributions-api.jogruber.de: the contribution calendar
//  - api.github.com: public repos, for the "new repo" days

export interface Day {
	date: string;
	count: number;
	level: 0 | 1 | 2 | 3 | 4;
}

export interface Contrib {
	days: Day[];
	total: number;
}

export interface Repo {
	name: string;
	stars: number;
}

/** Repos created on each day, keyed by YYYY-MM-DD. */
export type RepoDays = Record<string, Repo[]>;

export async function fetchContrib(user: string, timeoutMs = 10_000): Promise<Contrib | null> {
	try {
		const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${user}?y=last`, {
			signal: AbortSignal.timeout(timeoutMs),
		});
		if (!res.ok) return null;
		const json = (await res.json()) as { total?: Record<string, number>; contributions?: Day[] };
		const days = json.contributions ?? [];
		if (!days.length) return null;
		return { days, total: json.total?.lastYear ?? days.reduce((n, d) => n + d.count, 0) };
	} catch {
		return null;
	}
}

export async function fetchRepoDays(user: string, timeoutMs = 8_000): Promise<RepoDays | null> {
	try {
		const res = await fetch(`https://api.github.com/users/${user}/repos?per_page=100&type=owner`, {
			headers: { Accept: 'application/vnd.github+json' },
			signal: AbortSignal.timeout(timeoutMs),
		});
		if (!res.ok) return null;
		const repos = (await res.json()) as { name: string; created_at: string; fork: boolean; stargazers_count: number }[];
		const out: RepoDays = {};
		for (const r of repos) {
			if (r.fork) continue;
			const day = r.created_at.slice(0, 10);
			(out[day] ??= []).push({ name: r.name, stars: r.stargazers_count ?? 0 });
		}
		return out;
	} catch {
		return null;
	}
}

export const fmtDay = (iso: string) =>
	new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC',
	});

export interface Summary {
	total: number;
	longest: number;
	active: number;
	best: Day | null;
	weeks: number;
	lead: number;
	months: { col: number; label: string }[];
}

export function summarize({ days, total }: Contrib): Summary {
	let longest = 0;
	let run = 0;
	let active = 0;
	let best: Day | null = null;
	for (const d of days) {
		if (d.count > 0) {
			active++;
			run++;
			longest = Math.max(longest, run);
		} else run = 0;
		if (!best || d.count > best.count) best = d;
	}
	// Pad the front so the first column starts on a Sunday, like GitHub.
	const lead = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
	const weeks = Math.ceil((lead + days.length) / 7);
	const months: { col: number; label: string }[] = [];
	days.forEach((d, i) => {
		const date = new Date(d.date + 'T00:00:00Z');
		if (date.getUTCDate() !== 1 && i !== 0) return;
		const col = Math.floor((i + lead) / 7);
		if (months.length && col - months[months.length - 1].col < 3) return;
		months.push({ col, label: date.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }).slice(0, 3) });
	});
	return { total, longest, active, best, weeks, lead, months };
}

// A stable emoji per repo name, for the days a new repo appeared.
const EMOJI = ['🚀', '🌱', '⚡', '🛰️', '🧪', '🔥', '✨', '🧠', '🛠️', '🌍', '🎯', '📦'];
export function repoEmoji(name: string): string {
	let h = 0;
	for (const ch of name) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
	return EMOJI[h % EMOJI.length];
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * The day dots, as HTML. Each dot shows its count (or an emoji on a new
 * repo day); the column index drives the pop-in delay.
 */
export function cellsHTML(c: Contrib, s: Summary, repos: RepoDays = {}): string {
	const pad = '<i class="pad"></i>'.repeat(s.lead);
	return (
		pad +
		c.days
			.map((d, i) => {
				const col = Math.floor((i + s.lead) / 7);
				const made = repos[d.date];
				const repoAttr = made ? ` data-repos="${esc(made.map((r) => `${r.name}:${r.stars}`).join('|'))}"` : '';
				const label = made ? repoEmoji(made[0].name) : d.count > 0 ? String(d.count) : '';
				const cls = `l${d.level}${made ? ' new' : ''}${label.length > 2 ? ' long' : ''}`;
				return `<i class="${cls}" style="--col:${col}" data-date="${d.date}" data-count="${d.count}"${repoAttr}>${label}</i>`;
			})
			.join('')
	);
}

export function monthsHTML(s: Summary): string {
	return s.months.map((m) => `<span style="grid-column:${m.col + 1}">${m.label}</span>`).join('');
}
