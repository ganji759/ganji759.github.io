// Data model for the 3D workspace "room" skills section rendered by
// SkillsRoom.astro. Four stations in one room, each a place the character
// (added by a later 3D layer) can walk to. This file is the single source of
// truth for both the accessible baseline DOM and the future 3D hotspots, so
// nothing here depends on WebGL or JavaScript being available.
//
// Content is grounded in already-verified copy: the workbench/desk bios are
// the exact input-layer descriptions from the previous network diagram
// (originally paraphrased from About.astro), tag lists are re-exported
// unchanged from skills.ts with icons resolved through the same getTagIcon
// helper used elsewhere, corkboard entries are the actual projects from
// projects.ts (title/tagline reused verbatim, deep-linked to each ProjectCard
// via its slug id), and the window CTAs reuse the exact heading text and
// email already on Contact.astro.

import { primarySkillGroups, foundationSkillGroups } from './skills';
import { projects } from './projects';
import { getTagIcon, type TagIcon } from './icons';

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
	/** The always-visible label of the spot in the room, e.g. "Workbench". */
	hotspot: string;
	/** Short heading shown inside the station's opened panel. */
	heading: string;
	/** Real prose content (workbench/desk stations). */
	bio?: string;
	/** Skill tags with icons (workbench/desk stations). */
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

export const stations: Station[] = [
	{
		id: 'workbench',
		hotspot: 'Workbench',
		heading: 'Mechanical Engineering',
		bio: 'Trained as a mechanical engineer first: internships spent elbow-deep in diesel engines and hydraulics on Caterpillar heavy equipment. That is where the instrument-before-you-claim discipline comes from.',
		tags: toStationTags(foundationSkillGroups),
	},
	{
		id: 'desk',
		hotspot: 'Desk',
		heading: 'AI/ML Practice',
		bio: 'Now an AI/ML Engineer Intern at NEOTEX.ai and a PyTorch Ambassador for the Linux Foundation, organizing deep-learning events across Sub-Saharan Africa.',
		tags: toStationTags(primarySkillGroups),
	},
	{
		id: 'corkboard',
		hotspot: 'Corkboard',
		heading: 'Projects',
		projects: projects.map((project) => ({
			title: project.title,
			tagline: project.tagline,
			href: `#${project.slug}`,
		})),
		moreLink: { href: '#projects', label: 'View all projects' },
	},
	{
		id: 'window',
		hotspot: 'Window',
		heading: "Let's talk",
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
];
