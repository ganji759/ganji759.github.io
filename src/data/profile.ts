// Profile content: one source of truth for the page sections and the
// terminal commands. Ground truth: the resume (Resume_Pacifique_Mugisho.pdf,
// Dec 2026). Do not add claims that are not written there. The memberships
// are the one exception: their proof is the member pages and emails.

export const person = {
	name: 'Pacifique Mugisho',
	handle: 'ganji759',
	userHost: 'kwaba@fedora',
	role: 'AI/ML Engineer',
	email: 'pacymugisho@gmail.com',
	location: 'Kampala, Uganda',
	timezone: 'Africa/Kampala',
};

export const links = {
	github: 'https://github.com/ganji759',
	linkedin: 'https://www.linkedin.com/in/pacifique-mugisho-a487801b7',
	x: 'https://twitter.com/pacymugisho',
	email: `mailto:${person.email}`,
};

/** Things the intro line cycles through: "I build ___". */
export const buildsRotation = [
	'on-device ai with executorch',
	'multi-agent llm systems',
	'llms for african languages',
	'satellite & geospatial pipelines',
	'physics-informed neural nets',
];

/**
 * The fastfetch info block, same fields as the GitHub profile banner
 * (github-profile/make-fastfetch-banner.py). `null` is a blank line.
 * `href` makes a value a link; `#id` hrefs scroll inside the page.
 */
export interface FetchField {
	label: string;
	value: string;
	href?: string;
	/** A continuation row: dimmer, no label. */
	cont?: boolean;
	/** Hidden on phones, to keep the hero short. */
	minor?: boolean;
}

export const fetchFields: (FetchField | null)[] = [
	{ label: 'Name', value: 'Pacifique Mugisho' },
	{ label: 'Role', value: 'AI/ML Engineer (ex-Neotex, Brussels)', href: '#experience' },
	{ label: 'Ambassador', value: 'PyTorch Foundation', href: '#experience' },
	{ label: 'Location', value: 'Kampala, Uganda (EAT)' },
	{ label: 'Education', value: 'BSc Mechanical Engineering (Distinction)' },
	null,
	{ label: 'Focus', value: 'Edge AI · LLM fine-tuning · AI agents' },
	{ label: '', value: 'Computer Vision · Geospatial ML', cont: true },
	null,
	{ label: 'Languages', value: 'Python · TypeScript · C/C++ · Go · SQL' },
	{ label: 'ML', value: 'PyTorch · Transformers · vLLM · LoRA/QLoRA' },
	{ label: '', value: 'RAG · MCP · NVIDIA Triton', cont: true },
	{ label: 'Edge', value: 'ExecuTorch · OpenVINO · Qualcomm · TensorRT', minor: true },
	{ label: 'Cloud', value: 'Docker · Kubernetes · GCP · AWS · Azure', minor: true },
	{ label: 'Data', value: 'MongoDB · PostgreSQL · Azure Blob', minor: true },
	null,
	{ label: 'Projects', value: 'Shamba AI · HERON · Hodari', href: '#projects' },
	{ label: 'Open source', value: 'PyTorch ExecuTorch · Meshery (CNCF)', href: '#opensource' },
	{ label: 'Research', value: '1 peer-reviewed · 2 under review', href: '#research' },
	{ label: 'Community', value: 'Tech Program Lead, IndabaX DRC', href: '#community' },
	null,
	{ label: 'GitHub', value: 'github.com/ganji759', href: 'https://github.com/ganji759' },
	{ label: 'Email', value: 'pacymugisho@gmail.com', href: 'mailto:pacymugisho@gmail.com' },
];

/** Short and long bio. Bold spans are marked with **double stars**. */
export const bio = {
	// One title first (machine learning engineer), then the proof. AI
	// engineering, software engineering and data science show as the work
	// around the model. Mechanical engineering is the background story.
	short: [
		"hi, i'm pacifique, a **machine learning engineer**. i train models, make them small and fast, and ship them to real devices: phones, edge chips and the cloud.",
		'i also do the **ai engineering** and the **software engineering** around the model: fine-tuned llms, multi-agent apps with mcp, data pipelines, apis and web apps.',
		'my background is in **mechanical engineering**, and i combine it with what i learn in ml. i am a **pytorch ambassador** and i contribute to **executorch** and **meshery**.',
		'in my free time i like gaming, basketball and swimming.',
	],
	long: [
		"I'm Pacifique Mugisho, a **machine learning engineer**. I take a model from a notebook to a real device: I train it, make it small and fast, and ship it.",
		'Most of my work is **edge AI**. At **Neotex** I built embedded AI for smart livestock collars with OpenVINO and Qualcomm. My crop-health app, **Shamba AI**, runs a 2.7 MB model fully offline with ExecuTorch, at 87.8% accuracy. The **data science** comes first: I built satellite and weather pipelines, and a synthetic-data pipeline that raised usable data from 60% to 90%.',
		'On the **AI engineering** side, I fine-tune LLMs for African languages with LoRA and QLoRA, and I build multi-agent systems with RAG and MCP.',
		"I'm also a **software engineer**. I write the APIs, containers and web apps around the models, such as **HERON**, an AI hiring platform, and **Hodari**, a multi-agent tourist assistant. I contribute to open source too: **ExecuTorch** and **Meshery**.",
		'My background is in **mechanical engineering**. At a copper mine in the DR Congo I ran predictive maintenance on **Caterpillar and Epiroc** fleets, and later I worked on diesel engines and hydraulics as a **Caterpillar** service technician. I combine that experience with what I learn in ML, so I am at home with machines and sensors, not only with code.',
		"I'm a **PyTorch Ambassador**, and I lead the technical program of **Deep Learning IndabaX DRC**.",
		'In my free time I like gaming, basketball and swimming.',
	],
};

export interface TimelineEntry {
	role: string;
	org: string;
	location?: string;
	start: string;
	end: string;
	bullets: string[];
}

export const experience: TimelineEntry[] = [
	{
		role: 'AI/ML Engineer Intern',
		org: 'Neotex',
		location: 'Brussels, Belgium · Remote',
		start: 'Apr 2026',
		end: 'Jul 2026',
		bullets: [
			'Deployed production AI on the OpenAI and Google Gemini APIs for the Halisi platform, which serves agriculture and financial inclusion across African markets.',
			'Trained vision-language models to identify and recognize livestock, sized for constrained hardware.',
			'Built embedded AI for smart livestock collars: optimized models on edge hardware with OpenVINO and Qualcomm.',
			'Built a data pipeline with diffusion-model synthetic data that raised usable data capture from 60% to 90%.',
			'Automated Sentinel-2 satellite and ERA5 weather ingestion for agro-pastoral monitoring, cutting the manual share of the work from 90% to 30%. Containerized the services with Docker and queried 8+ GB across Azure Blob Storage and MongoDB.',
		],
	},
	{
		role: 'PyTorch Ambassador',
		org: 'PyTorch Foundation',
		location: 'San Francisco, US · Remote',
		start: 'Sep 2025',
		end: 'now',
		bullets: [
			'Organized 10+ local and virtual deep-learning events across Sub-Saharan Africa, connecting 300+ developers.',
			'Contribute to PyTorch open source projects, ExecuTorch included.',
			'Write tutorials and blog posts that make hard deep-learning ideas simple.',
		],
	},
	{
		role: 'Service Technician Intern',
		org: 'Caterpillar Inc.',
		location: 'Irving, US · Remote',
		start: 'Mar 2025',
		end: 'Aug 2025',
		bullets: [
			'Diagnosed simulated faults across diesel engines, hydraulics, electrical systems, and powertrains, with the reliability principles behind industrial predictive maintenance.',
			'Ran maintenance workflows and strict fault isolation, improving equipment reliability and safety compliance.',
		],
	},
	{
		role: 'Mechanical Design Engineer Intern',
		org: 'Tenke Fungurume Mining',
		location: 'Katanga, DR Congo',
		start: 'May 2023',
		end: 'Jul 2023',
		bullets: [
			'Produced 3D mechanical designs in AutoCAD and SolidWorks, and ran fluid-system analysis in AFT Fathom to speed up design validation and fix pipe-network bottlenecks.',
			'Ran predictive maintenance and condition monitoring on Caterpillar and Epiroc heavy machinery, tracked in SAP.',
		],
	},
];

export const community: TimelineEntry[] = [
	{
		role: 'Technical Program Lead',
		org: 'Deep Learning IndabaX DRC',
		start: 'Feb 2025',
		end: 'now',
		bullets: [
			'Co-organize a national AI conference in DR Congo, leading workshops and hackathons for 500+ developers, students, and researchers.',
			'Ran the 2025 flood-detection workshop that turned into the Sentinel-1/2 segmentation project I later shipped as a public repo.',
		],
	},
	{
		role: 'President',
		org: 'Mechanical Engineering Club (NEXT GEARS), Mapon University',
		start: 'Dec 2023',
		end: 'Nov 2024',
		bullets: [
			'Led multi-disciplinary project teams and pushed decisions through Python-based analysis instead of gut feel.',
			'Mentored 20+ students in SolidWorks, FreeCAD, and Python for engineering work.',
		],
	},
	{
		role: 'Vice President',
		org: 'Mechanical Engineering Club (NEXT GEARS), Mapon University',
		start: 'Nov 2022',
		end: 'Nov 2023',
		bullets: [
			'Co-led a solar cooker build, running CFD in COMSOL to check thermal performance before we cut any metal.',
			"Trained 20+ club members in AutoCAD and SolidWorks, raising the team's baseline CAD competency.",
		],
	},
];

/** Developer programs: membership only, not a job or a certificate. */
export interface Membership {
	name: string;
	meta: string;
	/** Real work with the same technology. */
	note?: string;
	/** Public page of the program. */
	href: string;
	/** Official logo file from nvidia.com or arm.com. `bg` is the tile. */
	logo: { src: string; alt: string; bg: string };
}

const nvidiaLogo = { src: '/memberships/nvidia.svg', alt: 'NVIDIA logo', bg: '#fff' };
const armLogo = { src: '/memberships/arm.svg', alt: 'Arm logo', bg: '#080225' };

export const memberships: Membership[] = [
	{
		name: 'NVIDIA Developer Program',
		meta: 'member since Apr 2025',
		href: 'https://developer.nvidia.com/developer-program',
		logo: nvidiaLogo,
	},
	{
		name: 'NVIDIA 6G Developer Program',
		meta: 'member since Dec 2026',
		href: 'https://developer.nvidia.com/6g-program',
		logo: nvidiaLogo,
	},
	{
		name: 'Arm Developer Program',
		meta: 'member',
		note: 'I ran Llama 3.2 1B on an Arm64 Android phone with ExecuTorch and XNNPACK.',
		href: 'https://developer.arm.com/arm-developer-program',
		logo: armLogo,
	},
];

/** Merged pull requests in open source projects, newest first. */
export interface Contribution {
	project: string;
	repo: string;
	pr: number;
	title: string;
	merged: string;
}

export const openSource: Contribution[] = [
	{
		project: 'PyTorch ExecuTorch',
		repo: 'pytorch/executorch',
		pr: 21418,
		title: 'Document how to limit build parallelism, so builds stop running out of memory on low-RAM machines',
		merged: 'Oct 2026',
	},
	{
		project: 'Meshery (CNCF)',
		repo: 'meshery/meshery',
		pr: 21651,
		title: 'Add a copy button to the mesheryctl command reference blocks',
		merged: 'Aug 2026',
	},
	{
		project: 'Meshery (CNCF)',
		repo: 'meshery/meshery',
		pr: 21609,
		title: 'Fix broken code block rendering on the command reference pages',
		merged: 'Aug 2026',
	},
	{
		project: 'PyTorch ExecuTorch',
		repo: 'meta-pytorch/executorch-examples',
		pr: 229,
		title: 'Clean up the example README and fix code samples that did not run',
		merged: 'May 2026',
	},
];

export interface Talk {
	title: string;
	event: string;
	date: string;
	href?: string;
	hrefLabel?: string;
}

export const talks: Talk[] = [
	{
		title: 'Server-side Boundaries for MCP Tools and Data',
		event: 'MCP Developer Summit, Nairobi',
		date: 'Nov 2026',
		href: 'https://github.com/ganji759/mcp-boundary-demo',
		hrefLabel: 'demo code',
	},
];

export type ResearchStatus = 'peer-reviewed' | 'under review' | 'in progress' | 'side project';

export interface ResearchEntry {
	title: string;
	status: ResearchStatus;
	meta: string[];
	abstract?: string;
	note?: string;
	/** Public link to the paper (DOI). */
	href?: string;
	/** Draw the "extends into" link from the entry above. */
	extends?: boolean;
}

export const research: ResearchEntry[] = [
	{
		title: 'Development of a Thermoacoustically-Driven Thermoacoustic Refrigerator Powered by Residual Heat',
		status: 'peer-reviewed',
		meta: ['IJETT 73(1)', '2025', '73% of Carnot'],
		href: 'https://doi.org/10.14445/22315381/IJETT-V73I1P117',
		abstract:
			'A refrigerator that runs on waste heat: a heat-driven engine makes sound, and the sound pumps heat. No compressor and no ozone-depleting refrigerant. In DeltaEC simulations the best configuration reached a COP of 4, 73% of the Carnot limit.',
	},
	{
		title: 'Physics-Informed ML in Thermoacoustics',
		status: 'in progress',
		meta: ['PINNs', 'PyTorch', 'conservation-law loss'],
		extends: true,
		abstract:
			'A physics-informed neural network modeling the same thermoacoustic wave dynamics, with conservation-law constraints folded into the loss function rather than learned purely from data. That cuts how much experimental data the model needs to converge, which is useful in a field where every data point comes off a physical rig, not a database.',
		note: 'code private, details on request',
	},
	{
		title:
			'Inference of a Thermoacoustic Mean-Temperature Field from Sparse Acoustic Data: Identifiability, Verification and Choice of Representation',
		status: 'under review',
		meta: ['2026'],
	},
	{
		title: 'Stochastic Spatial Agent-Based Model of Ebola Transmission under Fragmented Territorial Governance',
		status: 'under review',
		meta: ['2026', 'with Deep Learning IndabaX DRC'],
		abstract: 'An agent-based model of an Ebola outbreak with a governance layer, for regions where territorial control is split.',
	},
	{
		title: 'Geolocated Anomaly Detection for Mine Inspection Using a Low-Cost Quadruped Robot',
		status: 'side project',
		meta: ['2026'],
	},
];
