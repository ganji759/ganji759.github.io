// Project data for the Projects section.
// Ground truth: RESEARCH_DOSSIER.md. Do not add links, stats, or claims that
// aren't written there — private/unpublished repos get a badge, not a URL.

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

export type ProjectRepoStatus = 'public' | 'private' | 'unpublished';

export interface Project {
	slug: string;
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
	/** Actual state of the repo — drives whether a badge or a link renders. */
	repoStatus: ProjectRepoStatus;
	/** Shown instead of a dead link when there's nothing public to point to. */
	badge?: string;
	/** Small muted line disclosing team or fork provenance. */
	attribution?: string;
	links: ProjectLinks;
}

export const projects: Project[] = [
	{
		slug: 'heron',
		title: 'HERON',
		tagline:
			'AI hiring platform that screens 500+ resumes a minute and cuts a two-week process to one day.',
		description: [
			'Next.js frontend, Fastify API, and a separate Python AI service behind a queue.',
			'Gemini scores each candidate across 5 weighted dimensions; results land in MongoDB Atlas.',
			'Redis and BullMQ run the resume-processing queue; an MCP tool layer wires in email, database, and RAG lookups.',
			'Cut the hiring process from 2 weeks to 1 day.',
		],
		tags: ['Next.js', 'Fastify', 'Python', 'Gemini', 'MongoDB Atlas', 'Redis', 'BullMQ', 'MCP'],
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
		title: 'Hodari',
		tagline: 'A multi-agent tourist assistant for the 2026 FIFA World Cup, built on Google ADK.',
		description: [
			'Four agents — planner, itinerary, preferences, maps — coordinate through Google ADK, running Gemini 2.5 Flash on Vertex AI.',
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
			'SSE',
		],
		metric: { value: '13 → 1', label: 'LLM calls for simple queries' },
		featured: true,
		repoStatus: 'private',
		attribution:
			'5-person team project — I own the AI agent core and design system. Forked from upstream Jocos12/Tourist-AI-Agent-.',
		links: {
			live: 'https://hodari-frontend-377773225771.us-central1.run.app',
		},
	},
	{
		slug: 'sentilates',
		title: 'Sentilates',
		tagline: 'An end-to-end Sentinel-2 and weather data pipeline, orchestrated with Prefect.',
		description: [
			'CDSE OAuth pulls raw Sentinel-2 bands; the pipeline builds Cloud-Optimized GeoTIFFs and computes NDVI, NDWI, and EVI.',
			'Open-Meteo weather data enriches each scene; PostGIS, MongoDB, and Azure Blob persist the results.',
			'Prefect flows orchestrate idempotent scene ingestion — a re-run never double-processes a scene.',
			'Full Docker Compose stack (PostGIS, MongoDB, Azurite, Prefect UI) for local dev. Validated on Kigali and Naivasha AOIs.',
		],
		tags: ['Sentinel-2', 'Prefect', 'PostGIS', 'MongoDB', 'Azure Blob', 'Open-Meteo', 'Docker Compose'],
		metric: { value: '165', label: 'tests passing' },
		featured: true,
		repoStatus: 'unpublished',
		badge: 'Private repo — code on request',
		links: {},
	},
	{
		slug: 'shamba-ai',
		title: 'Shamba AI',
		tagline:
			'Photograph a sick crop, get a diagnosis and local-language advice — built for East African smallholder farmers.',
		description: [
			'Multilingual agricultural advisory agent for smallholder farmers across East Africa.',
			"Google Cloud Vision API reads the crop photo; Gemini and Vertex AI generate a diagnosis and advice in the farmer's language.",
			'Firebase handles auth and storage for the mobile-first flow.',
		],
		tags: ['Gemini API', 'Vertex AI', 'Firebase', 'Google Cloud Vision'],
		repoStatus: 'public',
		links: {
			code: 'https://github.com/ganji759/Smartagro',
			live: 'https://shamba-ai-500291060983.us-west1.run.app/',
			demo: 'https://ai.studio/apps/0a7332db-95fe-4f74-89a9-22762e138e49',
		},
	},
	{
		slug: 'flood-prediction',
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
		title: 'PINNs Workshop (PyTorch)',
		tagline: 'A physics-informed neural network built from scratch, taught as a PyTorch Ambassador workshop.',
		description: [
			'Models projectile motion under gravity with a PINN built from scratch in PyTorch.',
			'Autograd computes the ODE residual directly; training balances physics loss against data loss.',
			'Delivered as a hands-on tutorial tied to PyTorch Ambassador work.',
		],
		tags: ['PyTorch', 'Autograd', 'PINNs', 'ODE'],
		repoStatus: 'public',
		links: {
			code: 'https://github.com/ganji759/Worshop-on-PINNs-with-PyTorch',
		},
	},
	{
		slug: 'career-ops',
		title: 'career-ops',
		tagline: 'A personalized, extended fork of an open-source Claude-Code job-search pipeline.',
		description: [
			'Customized the scoring system and portal list on top of an open-source base — not built from scratch.',
			'Built a daily-apply-prep automation: Windows Task Scheduler stages up to 3 review-ready application packages every morning. It never auto-submits.',
		],
		tags: ['Claude Code', 'Automation', 'Windows Task Scheduler'],
		metric: { value: '3', label: 'applications sent, 64+ roles evaluated' },
		repoStatus: 'public',
		attribution: 'Personalized fork of the open-source santifer/career-ops.',
		links: {
			code: 'https://github.com/ganji759/career-ops',
		},
	},
	{
		slug: 'excalidraw-diagram-studio',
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
		attribution: 'Built on a forked template — the detection and counting logic is original.',
		links: {
			code: 'https://github.com/ganji759/YOLOv26-Smart-Inventor-Counter',
		},
	},
	{
		slug: 'multilingual-health-assistant',
		title: 'Multilingual Health Assistant',
		tagline:
			'A QLoRA fine-tune of Qwen2.5-7B for multilingual health Q&A, submitted to a Zindi ITU challenge.',
		description: [
			'QLoRA fine-tune of Qwen2.5-7B-Instruct in NF4 on a single A100.',
			'Optimized a blended objective: 0.37×ROUGE-1 + 0.37×ROUGE-L + 0.26×LLM-judge.',
			'Covers Akan, Amharic, Luganda, Swahili, and English for the Zindi ITU AI for Health challenge.',
		],
		tags: ['QLoRA', 'Qwen2.5-7B', 'NF4', 'ROUGE', 'LLM-judge'],
		repoStatus: 'private',
		badge: 'Private repo — code on request',
		links: {},
	},
	{
		slug: 'on-device-image-detection',
		title: 'On-device Offline Image Detection',
		tagline: 'YOLO11 exported through ExecuTorch for on-device Android inference with no cloud dependency.',
		description: [
			"YOLO11 exported to ExecuTorch's .pte format for on-device Android inference.",
			'Custom NMS post-processing runs on-device; quantization and pruning keep the mobile footprint small.',
			'No cloud dependency and no server-side inference cost — the model runs fully offline.',
		],
		tags: ['YOLO11', 'ExecuTorch', 'Android', 'Quantization', 'NMS'],
		repoStatus: 'private',
		badge: 'Private repo — code on request',
		links: {},
	},
	{
		slug: 'geoai-zindi',
		title: 'geoai_zindi',
		tagline: "A competition entry for Zindi's GeoAI Aquaculture Ponds challenge.",
		description: [
			"Entry to Zindi's GeoAI Aquaculture Ponds competition.",
			'Not published on GitHub — referenced here by name only.',
		],
		tags: ['GeoAI', 'Zindi'],
		repoStatus: 'unpublished',
		badge: 'Case study — not published',
		links: {},
	},
];
