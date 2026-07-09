// Data model for the neural-network skills diagram rendered by
// NetworkExplorer.astro. Three real layers (input -> hidden -> output) plus
// one CTA node, styled with the .glass-node--input/--hidden/--output/--cta
// variants already defined in global.css.
//
// Content here is grounded in already-verified copy: input-layer descriptions
// paraphrase About.astro, the CTA description reuses Contact.astro's heading
// verbatim, and hidden-layer tags/labels are re-exported unchanged from
// skills.ts (moved here once, not re-typed).

import { skillGroups } from './skills';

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
	/** In-page anchor the node's panel links to (output/cta nodes only). */
	href?: string;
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

export const outputNodes: NetworkNode[] = [
	{
		id: 'output-projects',
		layer: 'output',
		label: 'Projects',
		description: 'See the projects this feeds into.',
		href: '#projects',
	},
	{
		id: 'output-research',
		layer: 'output',
		label: 'Research',
		description: 'See the research and publications this feeds into.',
		href: '#research',
	},
	{
		id: 'output-community',
		layer: 'output',
		label: 'Community',
		description: 'See the community organizing and leadership this feeds into.',
		href: '#community',
	},
	{
		id: 'output-contact',
		layer: 'cta',
		label: "Let's talk",
		description: 'Open to AI/ML engineering roles.',
		href: '#contact',
	},
];

export const allNodes: NetworkNode[] = [...inputNodes, ...hiddenNodes, ...outputNodes];

/** Fully connected input -> hidden and hidden -> output/cta mesh, matching
 * the fan-out of an actual small neural network. */
export const edges: NetworkEdge[] = [
	...inputNodes.flatMap((input) =>
		hiddenNodes.map((hidden) => ({ from: input.id, to: hidden.id, role: 'amber' as const }))
	),
	...hiddenNodes.flatMap((hidden) =>
		outputNodes.map((output) => ({ from: hidden.id, to: output.id, role: 'sage' as const }))
	),
];
