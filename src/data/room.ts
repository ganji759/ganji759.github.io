// Data model for the workspace "world" rendered by SkillsRoom.astro: three
// rooms (Tech & AI, Mechanical Engineering, Community & Leadership), each a
// place the voxel character can walk to and inspect. This file is the single
// source of truth for both the accessible baseline DOM and the 3D hotspot
// layer, so nothing here depends on WebGL or JavaScript being available.
//
// Every station is grounded in already-verified copy: project stations reuse
// projects.ts verbatim (title/tagline/description/tags/metric/links),
// heavy-equipment/desk bios are the exact input-layer descriptions carried
// over from the original network diagram (paraphrased from About.astro),
// tag lists are re-exported unchanged from skills.ts (split across stations
// by where they actually apply, never duplicated), community stations reuse
// Leadership.astro's timeline bullets verbatim, the awards station reuses
// achievements.ts verbatim, and the window CTAs reuse Contact.astro's
// heading and email. Short connecting lines on cad-computer/robot/
// smart-factory/server-rack describe what the station represents, not new
// factual claims.

import { primarySkillGroups, foundationSkillGroups } from './skills';
import { projects, type Project } from './projects';
import { certifications, awards } from './achievements';
import { getTagIcon, type TagIcon } from './icons';

export type RoomId = 'tech' | 'mechanical' | 'community';

export interface RoomInfo {
	id: RoomId;
	label: string;
}

export const rooms: RoomInfo[] = [
	{ id: 'tech', label: 'Tech & AI Lab' },
	{ id: 'mechanical', label: 'Mechanical Engineering' },
	{ id: 'community', label: 'Community & Leadership' },
];

/** What the character does once it arrives at a station, driving the voxel
 * character's animation state. */
export type StationActivity = 'sit' | 'work' | 'present' | 'idle';

export interface StationTag {
	label: string;
	/** Resolved simple-icons glyph; undefined when no icon genuinely exists. */
	icon?: TagIcon;
}

export interface StationLink {
	label: string;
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
	/** Extra real bullet points (project descriptions, timeline bullets). */
	highlights?: string[];
	/** Skill tags with icons. */
	tags?: StationTag[];
	/** Headline metric, e.g. a project's result. */
	metric?: { value: string; label: string };
	/** Real outbound/in-page links (project code/live, "view all", etc.). */
	links?: StationLink[];
	/** Calls to action (window station). */
	ctas?: StationCta[];
}

function toStationTags(groups: typeof primarySkillGroups): StationTag[] {
	return groups.flatMap((group) =>
		group.tags.map((tag) => ({ label: tag, icon: getTagIcon(tag) }))
	);
}

const [aiGroup, ...restPrimaryGroups] = primarySkillGroups; // AI / ML, then Languages/Frameworks/Databases
const cloudGroup = restPrimaryGroups.find((g) => g.label === 'Cloud & DevOps')!;
const otherPrimaryGroups = restPrimaryGroups.filter((g) => g.label !== 'Cloud & DevOps');
const [cadGroup, cfdGroup] = foundationSkillGroups;

const SEE_EXPERIENCE: StationLink = { label: 'See experience', href: '#experience' };
const SEE_COMMUNITY: StationLink = { label: 'See full story', href: '#community' };

function projectStation(project: Project): Station {
	return {
		id: `project-${project.slug}`,
		room: 'tech',
		hotspot: project.title,
		heading: project.title,
		activity: 'idle',
		bio: project.tagline,
		highlights: project.description,
		tags: project.tags.map((tag) => ({ label: tag, icon: getTagIcon(tag) })),
		metric: project.metric,
		links: [
			project.links.code && { label: 'Code', href: project.links.code },
			project.links.live && { label: 'Live', href: project.links.live },
			project.links.demo && { label: 'Demo', href: project.links.demo },
			{ label: 'Open project card', href: `#${project.slug}` },
		].filter(Boolean) as StationLink[],
	};
}

export const stations: Station[] = [
	// ==================== Tech & AI Lab ====================
	{
		id: 'desk',
		room: 'tech',
		hotspot: 'Desk',
		heading: 'AI/ML Practice',
		activity: 'sit',
		bio: 'Now an AI/ML Engineer Intern at NEOTEX.ai and a PyTorch Ambassador for the Linux Foundation, organizing deep-learning events across Sub-Saharan Africa.',
		tags: toStationTags(otherPrimaryGroups),
		links: [SEE_EXPERIENCE],
	},
	{
		id: 'robot',
		room: 'tech',
		hotspot: 'Robot',
		heading: 'AI / ML Engineering',
		activity: 'work',
		bio: 'Where the AI/ML tooling lives: the models, agents, and vision systems that watch and act on the real world.',
		tags: toStationTags([aiGroup]),
		links: [SEE_EXPERIENCE],
	},
	{
		id: 'server-rack',
		room: 'tech',
		hotspot: 'Server Rack',
		heading: 'Cloud & Infrastructure',
		activity: 'idle',
		bio: 'Where the deployed systems actually run: containers, cloud runtimes, and the pipelines that ship them.',
		tags: toStationTags([cloudGroup]),
		links: [SEE_EXPERIENCE],
	},
	...projects.map(projectStation),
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

	// ==================== Mechanical Engineering ====================
	{
		id: 'heavy-equipment',
		room: 'mechanical',
		hotspot: 'Heavy Equipment',
		heading: 'Mechanical Engineering',
		activity: 'work',
		bio: 'Trained as a mechanical engineer first: internships spent elbow-deep in diesel engines and hydraulics on Caterpillar heavy equipment. That is where the instrument-before-you-claim discipline comes from.',
		links: [SEE_EXPERIENCE],
	},
	{
		id: 'cad-computer',
		room: 'mechanical',
		hotspot: 'CAD Computer',
		heading: 'CAD & Drafting',
		activity: 'sit',
		bio: 'Where mechanical designs get drafted and detailed before anything is built.',
		tags: toStationTags([cadGroup]),
		links: [SEE_EXPERIENCE],
	},
	{
		id: 'smart-factory',
		room: 'mechanical',
		hotspot: 'Smart Factory',
		heading: 'Predictive Maintenance',
		activity: 'work',
		bio: 'Ran maintenance and repair workflows on heavy machinery, the same reliability discipline behind industrial predictive-maintenance systems.',
		tags: toStationTags([cfdGroup]),
		links: [SEE_EXPERIENCE],
	},

	// ==================== Community & Leadership ====================
	{
		id: 'stage',
		room: 'community',
		hotspot: 'Stage',
		heading: 'Organizer, Deep Learning IndabaX DRC',
		activity: 'present',
		bio: 'Feb 2025 - Present',
		highlights: [
			"Co-organized national AI conference events across the Democratic Republic of Congo: the kind of ML education infrastructure that didn't exist locally before.",
			'Ran the 2025 flood-detection workshop that turned into the Sentinel-1/2 segmentation project I later shipped as a public repo.',
		],
		links: [SEE_COMMUNITY],
	},
	{
		id: 'whiteboard',
		room: 'community',
		hotspot: 'Whiteboard',
		heading: 'Mechanical Engineering Club (NEXT GEARS), Mapon University',
		activity: 'present',
		bio: 'President (Dec 2023 - Nov 2024), Vice President (Nov 2022 - Nov 2023)',
		highlights: [
			'Led multi-disciplinary project teams and pushed decisions through Python-based analysis instead of gut feel.',
			'Mentored 20+ students in SolidWorks, FreeCAD, and Python for engineering work.',
			'Co-led a solar cooker build, running CFD in COMSOL to check thermal performance before cutting any metal.',
			"Trained 20+ club members in AutoCAD and SolidWorks, raising the team's baseline CAD competency.",
		],
		links: [SEE_COMMUNITY],
	},
	{
		id: 'awards-shelf',
		room: 'community',
		hotspot: 'Awards Shelf',
		heading: 'Awards & Certifications',
		activity: 'idle',
		highlights: [
			...certifications.map((c) => `${c.name} - ${c.org}`),
			...awards.map((a) => `${a.year}: ${a.desc}`),
		],
		links: [{ label: 'See full list', href: '#achievements' }],
	},
];
