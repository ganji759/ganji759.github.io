// Project data for the Projects section.
// Ground truth: the resume (Dec 2026), then RESEARCH_DOSSIER.md for projects
// the resume leaves out. Do not add links, stats, or claims that aren't
// written there: private/unpublished repos get a badge, not a URL.

export interface ProjectMetric {
	/** The number, stated flatly. e.g. "165", "95%+", "13 → 1" */
	value: string;
	/** What the number measures. e.g. "tests passing" */
	label: string;
}

export interface ProjectLinks {
	/** Public source repo. Omit entirely if the repo is private or unpublished. */
	code?: string;
	/** Deployed/live application. */
	live?: string;
	/** Secondary demo (prototype, sandbox, etc). */
	demo?: string;
}

export type ProjectKind = 'llm' | 'edge' | 'vision' | 'geo' | 'physics';

export const projectKinds: { id: ProjectKind; label: string }[] = [
	{ id: 'llm', label: 'agents & llms' },
	{ id: 'edge', label: 'edge ai' },
	{ id: 'vision', label: 'vision' },
	{ id: 'geo', label: 'geospatial' },
	{ id: 'physics', label: 'physics-ml' },
];

export type ProjectRepoStatus = 'public' | 'private' | 'unpublished';

export interface Project {
	slug: string;
	/** Filter groups on the page: llm = agents and LLMs, geo = geospatial. */
	kind: ProjectKind[];
	title: string;
	/** One-line summary shown directly under the title. */
	tagline: string;
	/** 2-4 bullets, grounded in the dossier. */
	description: string[];
	/** Tech-stack tags, rendered as a mono tag row. */
	tags: string[];
	/** Headline result, rendered large (featured) or inline (standard) in mono + accent. */
	metric?: ProjectMetric;
	/** Wide "featured" card treatment vs standard grid card. */
	featured?: boolean;
	/** Actual state of the repo: drives whether a badge or a link renders. */
	repoStatus: ProjectRepoStatus;
	/** Shown instead of a dead link when there's nothing public to point to. */
	badge?: string;
	/** Small muted line disclosing team or fork provenance. */
	attribution?: string;
	/** A real image from the project (a result, a plot, the app). Shown inside
	 *  the open folder. Without one, the folder's glass cover shows there. */
	shot?: { src: string; alt: string };
	links: ProjectLinks;
}

export const projects: Project[] = [
	{
		slug: 'shamba-ai',
		kind: ['edge', 'vision'],
		title: 'Shamba AI',
		tagline:
			'Offline crop-health assistant for East African farmers. The model runs on the phone, the laptop, or in the browser.',
		description: [
			'Photograph one sick leaf, get the disease, how urgent it is, and what to do, in English, Kiswahili, or French. Photos never leave the device.',
			'MobileNetV4 fine-tuned on 12,280 field photos from Uganda and Tanzania: 14 conditions across beans, cassava, maize, and banana. 87.8% test accuracy, 88.6% macro F1.',
			'One PyTorch model, exported with ExecuTorch to Android, the browser (PWA), and a laptop CLI.',
			'The 2.7 MB int8 model runs in 1.9 ms (median) on an Intel i5-8250U CPU.',
		],
		tags: ['PyTorch', 'ExecuTorch', 'MobileNetV4', 'Kotlin', 'TypeScript', 'React', 'FastAPI', 'PostgreSQL', 'Terraform'],
		metric: { value: '87.8%', label: 'test accuracy, fully offline' },
		featured: true,
		repoStatus: 'public',
		shot: {
			src: '/projects/shamba-ai-shot.webp',
			alt: 'Three Shamba AI screens: check a leaf, the diagnosis with urgency and next steps, and the disease library by crop.',
		},
		links: {
			code: 'https://github.com/ganji759/shamba-ai',
			live: 'https://ganji759.github.io/shamba-ai/',
		},
	},
	{
		slug: 'heron',
		kind: ['llm'],
		title: 'HERON',
		tagline:
			'AI hiring platform that screens 500+ resumes a minute and cuts a two-week process to one day.',
		description: [
			'Gemini-powered agents call MCP tools to fetch jobs, screen and shortlist candidates, schedule interviews, and send emails.',
			'Each resume is scored against fixed skill, education, and experience criteria; results land in MongoDB Atlas.',
			'Next.js front end, a Node.js (Fastify) API, and a Python AI service. Redis and BullMQ run the resume queue; RAG lookups add context.',
			'In production on Vercel. Cut the hiring cycle from two weeks to one day.',
		],
		tags: ['Gemini API', 'Vertex AI', 'MCP', 'RAG', 'Next.js', 'Node.js', 'MongoDB Atlas', 'Redis', 'Tailwind CSS'],
		metric: { value: '500+/min', label: 'resumes screened' },
		featured: true,
		repoStatus: 'public',
		links: {
			code: 'https://github.com/ganji759/job-ai-screener',
			live: 'https://ai-hr-pi.vercel.app/',
		},
	},
	{
		slug: 'hodari',
		kind: ['llm'],
		title: 'Hodari',
		tagline: 'A multi-agent tourist assistant for the 2026 FIFA World Cup, built on Google ADK.',
		description: [
			'Four agents (planner, itinerary, preferences, maps) coordinate through Google ADK, running Gemini 2.5 Flash on Vertex AI.',
			'SSE streams progress events, cutting perceived latency from about 147 seconds of silence to real-time feedback.',
			'Atlas Vector Search matches user preferences; an agent-driven map_control tool operates the map UI directly.',
			'Google, GitHub, and email OAuth for sign-in; deployed on Google Cloud Run.',
		],
		tags: [
			'Google ADK',
			'Gemini 2.5 Flash',
			'Vertex AI',
			'Next.js',
			'Cloud Run',
			'Atlas Vector Search',
			'Google Maps API',
			'MCP',
			'SSE',
		],
		metric: { value: '13 → 1', label: 'LLM calls for simple queries' },
		featured: true,
		repoStatus: 'private',
		attribution:
			'5-person team project: I own the AI agent core and design system. Forked from upstream Jocos12/Tourist-AI-Agent-.',
		links: {
			live: 'https://hodari-frontend-377773225771.us-central1.run.app',
		},
	},
	{
		slug: 'multilingual-health-assistant',
		kind: ['llm'],
		title: 'Multilingual Health Assistant',
		tagline: 'Fine-tuned LLMs that answer health questions in Amharic, Akan, Luganda, Swahili, and English.',
		description: [
			'Built for the Multilingual Health Question Answering in Low-Resource African Languages challenge, across Ethiopia, Ghana, Kenya, and Uganda.',
			'Fine-tuned Qwen2.5-7B and Gemma 12B with LoRA and QLoRA, scaling from a small baseline to 7B on a 12 GB GPU by tuning the vLLM memory allocation.',
			'End-to-end pipeline with automatic per-language ROUGE-1 and ROUGE-L evaluation.',
		],
		tags: ['PyTorch', 'Hugging Face', 'Transformers', 'LoRA', 'QLoRA', 'vLLM', 'NVIDIA Triton', 'Qwen2.5-7B'],
		repoStatus: 'private',
		badge: 'Private repo - code on request',
		links: {},
	},
	{
		slug: 'on-device-image-detection',
		kind: ['edge', 'vision'],
		title: 'On-device Offline Image Detection',
		tagline: 'YOLO11 exported through ExecuTorch for on-device Android inference with no cloud dependency.',
		description: [
			"YOLO11 exported to ExecuTorch's .pte format for on-device Android inference.",
			'Custom NMS post-processing runs on-device; post-training quantization and structured pruning balance accuracy and latency on the phone.',
			'No cloud dependency and no server-side inference cost; the model runs fully offline.',
		],
		tags: ['YOLO11', 'ExecuTorch', 'PyTorch', 'Kotlin', 'Android', 'Quantization', 'Pruning'],
		repoStatus: 'private',
		badge: 'Private repo - code on request',
		links: {},
	},
	{
		slug: 'sentilates',
		kind: ['geo'],
		title: 'Sentilates',
		tagline: 'An end-to-end Sentinel-2 and weather data pipeline, orchestrated with Prefect.',
		description: [
			'CDSE OAuth pulls raw Sentinel-2 bands; the pipeline builds Cloud-Optimized GeoTIFFs and computes NDVI, NDWI, and EVI.',
			'Open-Meteo weather data enriches each scene; PostGIS, MongoDB, and Azure Blob persist the results.',
			'Prefect flows orchestrate idempotent scene ingestion; a re-run never double-processes a scene.',
			'Full Docker Compose stack (PostGIS, MongoDB, Azurite, Prefect UI) for local dev. Validated on Kigali and Naivasha AOIs.',
		],
		tags: ['Sentinel-2', 'Prefect', 'PostGIS', 'MongoDB', 'Azure Blob', 'Open-Meteo', 'Docker Compose'],
		metric: { value: '165', label: 'tests passing' },
		repoStatus: 'unpublished',
		badge: 'Private repo - code on request',
		links: {},
	},
	{
		slug: 'flood-prediction',
		kind: ['vision', 'geo'],
		title: 'Flood Prediction Using Satellite Imagery',
		tagline: 'Segmentation ensemble on Sentinel-1/2 imagery flags flooding in Kinshasa at 95%+ accuracy.',
		description: [
			'Ensemble of ResNet, DenseNet, and Vision Transformer segmentation models trained on Sentinel-1/2 imagery.',
			'AWS S3 ingestion feeds the pipeline; QGIS handles preprocessing.',
			'Built for and taught as an IndabaX DRC 2025 workshop.',
		],
		tags: ['PyTorch', 'ResNet', 'DenseNet', 'Vision Transformers', 'Sentinel-1/2', 'AWS S3', 'QGIS'],
		metric: { value: '95%+', label: 'flood detection accuracy' },
		repoStatus: 'public',
		links: {
			code: 'https://github.com/ganji759/Flood-Prediction-Using-Machine-Learning',
		},
	},
	{
		slug: 'pinns-workshop',
		kind: ['physics'],
		title: 'PINNs Workshop (PyTorch)',
		tagline: 'A physics-informed neural network built from scratch, taught as a PyTorch Ambassador workshop.',
		description: [
			'Models projectile motion under gravity with a PINN built from scratch in PyTorch.',
			'Autograd computes the ODE residual directly; training balances physics loss against data loss.',
			'Delivered as a hands-on tutorial tied to PyTorch Ambassador work.',
		],
		tags: ['PyTorch', 'Autograd', 'PINNs', 'ODE'],
		repoStatus: 'public',
		shot: {
			src: '/projects/pinns-workshop-shot.webp',
			alt: 'Training result after 2,000 steps: the PINN trajectory matches the analytical projectile curves, with data and physics loss plots.',
		},
		links: {
			code: 'https://github.com/ganji759/Worshop-on-PINNs-with-PyTorch',
		},
	},
	{
		slug: 'excalidraw-diagram-studio',
		kind: ['llm'],
		title: 'Excalidraw Diagram Studio',
		tagline: 'Turns a natural-language prompt into an editable Excalidraw diagram.',
		description: [
			'Gemini parses the prompt into a diagram graph; ELK computes the layout.',
			'Renders directly into an editable Excalidraw canvas via a Next.js front end.',
		],
		tags: ['Next.js', 'Gemini', 'ELK', 'Excalidraw'],
		repoStatus: 'public',
		links: {
			code: 'https://github.com/ganji759/excalidraw-diagram-studio',
		},
	},
	{
		slug: 'yolov26-inventory-counter',
		kind: ['vision'],
		title: 'YOLOv26 Smart Inventory Counter',
		tagline: 'Real-time conveyor-belt object counting with zero double-counts on test video.',
		description: [
			'YOLOv26 fine-tuned on a custom Roboflow fruit dataset for real-time detection.',
			'ByteTrack/BoT-SORT hold persistent tracks across frames on the conveyor belt.',
			'Custom buffer-zone counting logic solves double-counting at the frame boundary.',
		],
		tags: ['YOLOv26', 'ByteTrack', 'BoT-SORT', 'Roboflow', 'Computer Vision'],
		metric: { value: '100%', label: 'counting accuracy on test video' },
		repoStatus: 'public',
		attribution: 'Built on a forked template; the detection and counting logic is original.',
		links: {
			code: 'https://github.com/ganji759/YOLOv26-Smart-Inventor-Counter',
		},
	},
];
