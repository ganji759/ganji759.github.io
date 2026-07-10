// Data model for the neural-network skills diagram rendered by
// NetworkExplorer.astro. Three real layers (input -> hidden -> output) plus
// two CTA nodes, styled with the .glass-node--input/--hidden/--output/--cta
// variants already defined in global.css.
//
// Content here is grounded in already-verified copy: input-layer descriptions
// paraphrase About.astro, hidden-layer tags/labels are re-exported unchanged
// from skills.ts, and output nodes are the actual projects from projects.ts
// (title/tagline/description/metric, reused verbatim rather than re-typed).
//
// hidden -> output edges are NOT a dumb fully-connected mesh: each project
// only connects to the skill groups whose tags it actually lists (see
// PROJECT_SKILL_LINKS below), so tracing a project back through the diagram
// reflects a real tool/skill relationship instead of a decorative one.

import { skillGroups } from './skills';
import { projects } from './projects';

export type NodeLayer = 'input' | 'hidden' | 'output' | 'cta';
export type EdgeRole = 'amber' | 'sage';

export interface NetworkNode {
	id: string;
	layer: NodeLayer;
	label: string;
	/** Short prose shown in the node's panel (input/output/cta nodes). */
	description?: string;
	/** Skill tags shown in the node's panel (hidden nodes only). */
	tags?: string[];
	/**
	 * Short, real content snippets shown in output-node panels, pulled
	 * straight from projects.ts, so exploring the diagram resolves into
	 * actual payload instead of a bare "see the X this feeds into" + link.
	 */
	highlights?: string[];
	/** In-page anchor the node's panel links to (output/cta nodes only). */
	href?: string;
	/** Link text shown before the arrow; defaults to "Go to section". */
	linkLabel?: string;
}

export interface NetworkEdge {
	from: string;
	to: string;
	role: EdgeRole;
}

export const inputNodes: NetworkNode[] = [
	{
		id: 'input-foundation',
		layer: 'input',
		label: 'Mechanical Engineering',
		description:
			'Trained as a mechanical engineer first: internships spent elbow-deep in diesel engines and hydraulics on Caterpillar heavy equipment. That is where the instrument-before-you-claim discipline comes from.',
	},
	{
		id: 'input-practice',
		layer: 'input',
		label: 'AI / ML Engineering',
		description:
			'Now an AI/ML Engineer Intern at NEOTEX.ai and a PyTorch Ambassador for the Linux Foundation, organizing deep-learning events across Sub-Saharan Africa.',
	},
];

export const hiddenNodes: NetworkNode[] = skillGroups.map((group, index) => ({
	id: `hidden-${index}`,
	layer: 'hidden',
	label: group.label,
	tags: group.tags,
}));

const hiddenIndexByLabel = new Map(skillGroups.map((group, index) => [group.label, index]));

function hiddenIds(...labels: string[]): string[] {
	return labels.map((label) => `hidden-${hiddenIndexByLabel.get(label)}`);
}

/**
 * Which hidden (skill-group) nodes each project genuinely draws on, judged
 * from the tags already listed on that project in projects.ts. Skipped when
 * a project's tags don't map onto any of the 7 skill groups (no group is
 * invented to force a connection).
 */
const PROJECT_SKILL_LINKS: Record<string, string[]> = {
	heron: hiddenIds('AI / ML', 'Languages', 'Frameworks', 'Databases'),
	hodari: hiddenIds('AI / ML', 'Frameworks', 'Cloud & DevOps'),
	sentilates: hiddenIds('Frameworks', 'Cloud & DevOps', 'Databases'),
	'shamba-ai': hiddenIds('AI / ML'),
	'flood-prediction': hiddenIds('AI / ML', 'Cloud & DevOps'),
	'pinns-workshop': hiddenIds('AI / ML'),
	'career-ops': hiddenIds('AI / ML'),
	'excalidraw-diagram-studio': hiddenIds('AI / ML', 'Frameworks'),
	'yolov26-inventory-counter': hiddenIds('AI / ML'),
	'multilingual-health-assistant': hiddenIds('AI / ML'),
	'on-device-image-detection': hiddenIds('AI / ML'),
	'geoai-zindi': hiddenIds('AI / ML'),
};

const projectOutputNodes: NetworkNode[] = projects.map((project) => ({
	id: `output-${project.slug}`,
	layer: 'output',
	label: project.title,
	description: project.tagline,
	highlights: [
		...project.description.slice(0, 2),
		...(project.metric ? [`${project.metric.value} ${project.metric.label}`] : []),
	],
	href: `#${project.slug}`,
	linkLabel: 'View project',
}));

const ctaNodes: NetworkNode[] = [
	{
		id: 'cta-collaborate',
		layer: 'cta',
		label: 'Collaborate',
		description: 'Open to collaborating on AI/ML projects, research, and open-source work.',
		href: 'mailto:pacymugisho@gmail.com',
		linkLabel: 'Email me',
	},
	{
		id: 'cta-roles',
		layer: 'cta',
		label: 'New roles',
		description: 'Open to AI/ML engineering roles.',
		href: '#contact',
		linkLabel: 'Go to section',
	},
];

export const outputNodes: NetworkNode[] = [...projectOutputNodes, ...ctaNodes];

export const allNodes: NetworkNode[] = [...inputNodes, ...hiddenNodes, ...outputNodes];

/** Input -> hidden stays a full fan-out: both identities feed every skill
 * area broadly. Hidden -> project only connects where PROJECT_SKILL_LINKS
 * says the project actually uses that skill group; hidden -> CTA stays a
 * full fan-out too, since the whole practice funnels into being available
 * for work. */
export const edges: NetworkEdge[] = [
	...inputNodes.flatMap((input) =>
		hiddenNodes.map((hidden) => ({ from: input.id, to: hidden.id, role: 'amber' as const }))
	),
	...projectOutputNodes.flatMap((output) => {
		const slug = output.id.replace(/^output-/, '');
		const linkedHiddenIds = PROJECT_SKILL_LINKS[slug] ?? [];
		return linkedHiddenIds.map((hiddenId) => ({ from: hiddenId, to: output.id, role: 'sage' as const }));
	}),
	...ctaNodes.flatMap((cta) => hiddenNodes.map((hidden) => ({ from: hidden.id, to: cta.id, role: 'sage' as const }))),
];
