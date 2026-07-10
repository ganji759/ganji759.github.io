// Data model for the workspace "world" rendered by SkillsRoom.astro: two
// rooms (Tech & AI, Mechanical Engineering), each holding a handful of
// stations the character can walk to. This file is the single source of
// truth for both the accessible baseline DOM and the 3D/2D hotspot layer, so
// nothing here depends on WebGL or JavaScript being available.
//
// Content is grounded in already-verified copy: the engine/desk bios are the
// exact input-layer descriptions carried over from the original network
// diagram (originally paraphrased from About.astro), tag lists are
// re-exported unchanged from skills.ts (split across stations by where they
// actually apply, never duplicated), corkboard entries are the actual
// projects from projects.ts (title/tagline reused verbatim, deep-linked to
// each ProjectCard via its slug id), and the window CTAs reuse the exact
// heading text and email already on Contact.astro. The short connecting
// lines on cad-computer/robot/aircraft are descriptive copy about what the
// station represents, not new factual claims.

import { primarySkillGroups, foundationSkillGroups } from './skills';
import { projects } from './projects';
import { getTagIcon, type TagIcon } from './icons';

export type RoomId = 'tech' | 'mechanical';

export interface RoomInfo {
	id: RoomId;
	label: string;
}

export const rooms: RoomInfo[] = [
	{ id: 'tech', label: 'Tech & AI' },
	{ id: 'mechanical', label: 'Mechanical Engineering' },
];

/** What the character does once it arrives at a station, driving the 2D
 * sprite's animation state. */
export type StationActivity = 'sit' | 'work' | 'idle';

export interface StationTag {
	label: string;
	/** Resolved simple-icons glyph; undefined when no icon genuinely exists. */
	icon?: TagIcon;
}

export interface StationProject {
	title: string;
	tagline: string;
	/** In-page anchor to the project's card (ProjectCard renders id={slug}). */
	href: string;
}

export interface StationCta {
	label: string;
	description: string;
	href: string;
	linkText: string;
}

export interface Station {
	id: string;
	room: RoomId;
	/** The always-visible label of the spot in the room, e.g. "Desk". */
	hotspot: string;
	/** Short heading shown inside the station's opened panel. */
	heading: string;
	/** What the character is doing once it walks here. */
	activity: StationActivity;
	/** Real prose content. */
	bio?: string;
	/** Skill tags with icons. */
	tags?: StationTag[];
	/** Project links (corkboard station). */
	projects?: StationProject[];
	/** "View all projects" style link shown after the project list. */
	moreLink?: { href: string; label: string };
	/** Calls to action (window station). */
	ctas?: StationCta[];
}

function toStationTags(groups: typeof primarySkillGroups): StationTag[] {
	return groups.flatMap((group) =>
		group.tags.map((tag) => ({ label: tag, icon: getTagIcon(tag) }))
	);
}

const [aiGroup, ...restPrimaryGroups] = primarySkillGroups; // AI / ML, then Languages/Frameworks/Cloud & DevOps/Databases
const [cadGroup, cfdGroup] = foundationSkillGroups;

const SEE_EXPERIENCE = { href: '#experience', label: 'See experience' };

export const stations: Station[] = [
	// ---- Tech & AI room ----
	{
		id: 'desk',
		room: 'tech',
		hotspot: 'Desk',
		heading: 'AI/ML Practice',
		activity: 'sit',
		bio: 'Now an AI/ML Engineer Intern at NEOTEX.ai and a PyTorch Ambassador for the Linux Foundation, organizing deep-learning events across Sub-Saharan Africa.',
		tags: toStationTags(restPrimaryGroups),
		moreLink: SEE_EXPERIENCE,
	},
	{
		id: 'robot',
		room: 'tech',
		hotspot: 'Robot',
		heading: 'AI / ML Engineering',
		activity: 'work',
		bio: 'Where the AI/ML tooling lives: the models, agents, and vision systems that watch and act on the real world.',
		tags: toStationTags([aiGroup]),
		moreLink: SEE_EXPERIENCE,
	},
	{
		id: 'corkboard',
		room: 'tech',
		hotspot: 'Corkboard',
		heading: 'Projects',
		activity: 'idle',
		projects: projects.map((project) => ({
			title: project.title,
			tagline: project.tagline,
			href: `#${project.slug}`,
		})),
		moreLink: { href: '#projects', label: 'View all projects' },
	},
	{
		id: 'window',
		room: 'tech',
		hotspot: 'Window',
		heading: "Let's talk",
		activity: 'idle',
		ctas: [
			{
				label: 'Collaborate',
				description: 'Open to collaborating on AI/ML projects, research, and open-source work.',
				href: 'mailto:pacymugisho@gmail.com',
				linkText: 'Email me',
			},
			{
				label: 'New roles',
				description: 'Open to AI/ML engineering roles.',
				href: '#contact',
				linkText: 'Go to section',
			},
		],
	},

	// ---- Mechanical Engineering room ----
	{
		id: 'engine',
		room: 'mechanical',
		hotspot: 'Engine',
		heading: 'Mechanical Engineering',
		activity: 'work',
		bio: 'Trained as a mechanical engineer first: internships spent elbow-deep in diesel engines and hydraulics on Caterpillar heavy equipment. That is where the instrument-before-you-claim discipline comes from.',
		moreLink: SEE_EXPERIENCE,
	},
	{
		id: 'cad-computer',
		room: 'mechanical',
		hotspot: 'CAD Computer',
		heading: 'CAD & Drafting',
		activity: 'sit',
		bio: 'Where mechanical designs get drafted and detailed before anything is built.',
		tags: toStationTags([cadGroup]),
		moreLink: SEE_EXPERIENCE,
	},
	{
		id: 'aircraft',
		room: 'mechanical',
		hotspot: 'Aircraft',
		heading: 'Simulation & Analysis',
		activity: 'work',
		bio: 'Where a design gets tested against physics before anyone trusts it.',
		tags: toStationTags([cfdGroup]),
		moreLink: SEE_EXPERIENCE,
	},
];
