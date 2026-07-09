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
	/**
	 * Short, real content snippets shown in output-node panels (title/metric
	 * pairs pulled straight from projects.ts, Research.astro, and
	 * Leadership.astro) so exploring the diagram resolves into actual payload
	 * instead of a bare "see the X this feeds into" + link.
	 */
	highlights?: string[];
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
		description: 'Where the skills above ship as real systems.',
		highlights: [
			'HERON: screens 500+ resumes a minute, cuts hiring from 2 weeks to 1 day.',
			'Hodari: 5-person multi-agent tourist assistant for the 2026 FIFA World Cup.',
			'Shamba AI: crop-disease diagnosis and advice for East African smallholder farmers.',
		],
		href: '#projects',
	},
	{
		id: 'output-research',
		layer: 'output',
		label: 'Research',
		description: 'Where the physics-informed and mechanical background surfaces as published work.',
		highlights: [
			'Thermoacoustically-driven refrigerator: peer-reviewed, 70% Carnot efficiency, zero-GWP gases.',
			'Physics-Informed ML in Thermoacoustics: its PyTorch PINN computational counterpart.',
		],
		href: '#research',
	},
	{
		id: 'output-community',
		layer: 'output',
		label: 'Community',
		description: 'Where the practice gets taught back to other engineers.',
		highlights: [
			'Organizer, Deep Learning IndabaX DRC (Feb 2025 - Present).',
			'President, then Vice President, Mechanical Engineering Club, Mapon University.',
		],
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
