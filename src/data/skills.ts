// Skill group data: single source of truth for the tag lists rendered by the
// stack section (see Stack.astro).
// Groups follow the resume's SKILLS block (Dec 2026), plus tools the
// projects on this page use.

export interface SkillGroup {
	label: string;
	tags: string[];
}

export const primarySkillGroups: SkillGroup[] = [
	{
		label: 'Languages',
		tags: ['Python', 'JavaScript', 'TypeScript', 'C/C++', 'Go', 'SQL', 'MATLAB'],
	},
	{
		label: 'ML / DL',
		tags: ['PyTorch', 'Hugging Face Transformers', 'Vision Transformers', 'Physical AI', 'Physics-Informed ML'],
	},
	{
		label: 'LLMs & GenAI',
		tags: ['LoRA', 'QLoRA', 'RAG', 'AI agents', 'MCP', 'vLLM', 'NVIDIA Triton', 'Google ADK', 'LangGraph', 'Gemini API', 'Diffusion models'],
	},
	{
		label: 'Computer vision',
		tags: ['OpenCV', 'YOLO', 'VLMs', 'Geospatial AI', 'Sentinel-2', 'QGIS'],
	},
	{
		label: 'Edge AI',
		tags: ['ExecuTorch', 'TensorRT', 'OpenVINO', 'Qualcomm', 'Arm', 'Quantization', 'Pruning', 'On-device inference'],
	},
	{
		label: 'MLOps & cloud',
		tags: ['Docker', 'Kubernetes', 'Google Cloud', 'AWS', 'Azure', 'CI/CD', 'Git', 'Linux', 'Prefect', 'Terraform'],
	},
	{
		label: 'Backend & web',
		tags: ['FastAPI', 'Flask', 'Node.js', 'Express', 'React', 'Next.js', 'REST APIs'],
	},
	{
		label: 'Databases',
		tags: ['MongoDB', 'PostgreSQL', 'PostGIS', 'MySQL', 'Redis', 'Atlas Vector Search'],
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

// The skills the hero's ASCII portrait is made of (portrait.ts): a hover or
// a tap on the face shows them. Lower case and snake_case, like code. The
// first words fill the top of the head.
export const portraitWords: string[] = [
	'machine_learning',
	'software_engineering',
	'ai_engineering',
	'edge_ai',
	'pytorch',
	'executorch',
	'mechanical_engineering',
	'llm_fine_tuning',
	'ai_agents',
	'computer_vision',
	'data_science',
	'geospatial_ai',
	'python',
	'typescript',
	'c++',
	'go',
	'sql',
	'transformers',
	'vllm',
	'lora',
	'qlora',
	'rag',
	'mcp',
	'triton',
	'openvino',
	'qualcomm',
	'tensorrt',
	'quantization',
	'docker',
	'kubernetes',
	'gcp',
	'aws',
	'azure',
	'fastapi',
	'react',
	'mongodb',
	'postgresql',
	'opencv',
	'yolo',
	'solidworks',
	'ansys',
];
