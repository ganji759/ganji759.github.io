// Skill group data: single source of truth for the "hidden layer" of the
// network diagram (see NetworkExplorer.astro / network.ts) and for the
// plain-text tag lists rendered inside each hidden-node section.
// Moved verbatim from the old Skills.astro so the tag lists are defined once
// and never re-typed by hand.

export interface SkillGroup {
	label: string;
	tags: string[];
}

export const primarySkillGroups: SkillGroup[] = [
	{
		label: 'AI / ML',
		tags: [
			'PyTorch',
			'Physics-Informed ML',
			'LangGraph',
			'LangChain',
			'Google ADK',
			'Computer Vision',
			'OpenCV',
			'YOLO',
			'MobileNetV2',
			'NLP',
			'Transformers',
			'Embeddings',
			'RAG',
			'Atlas Vector Search',
			'vLLM',
			'Hugging Face',
			'Ollama',
			'LLM Fine-tuning',
			'Gemini API',
		],
	},
	{
		label: 'Languages',
		tags: ['Python', 'JavaScript', 'MATLAB', 'C/C++', 'CSS'],
	},
	{
		label: 'Frameworks',
		tags: ['FastAPI', 'React', 'Node.js', 'Next.js', 'Langfuse', 'Prefect'],
	},
	{
		label: 'Cloud & DevOps',
		tags: [
			'Docker',
			'AWS',
			'Google Cloud',
			'Google Cloud Run',
			'Azure',
			'Azure Blob Storage',
			'Kubernetes',
			'Linux',
			'Git/GitHub',
			'CI/CD',
			'REST APIs',
		],
	},
	{
		label: 'Databases',
		tags: ['MongoDB', 'PostgreSQL', 'PostGIS', 'Redis'],
	},
];

export const foundationSkillGroups: SkillGroup[] = [
	{
		label: 'CAD',
		tags: ['SolidWorks', 'AutoCAD', 'Autodesk Inventor', 'Revit', 'Civil 3D', 'FreeCAD'],
	},
	{
		label: 'CFD / Simulation',
		tags: ['Ansys', 'Cradle CFD', 'COMSOL Multiphysics', 'SAP', 'SimScape'],
	},
];

/** All 7 skill groups, in the order they appear as hidden-layer nodes. */
export const skillGroups: SkillGroup[] = [...primarySkillGroups, ...foundationSkillGroups];
