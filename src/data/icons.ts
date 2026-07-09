// Tag -> simple-icons lookup, checked against the installed package's own
// data rather than guessed. A tag only gets an icon when its exact title
// exists in simple-icons AND the icon is genuinely the same technology (a
// same-name-but-different-thing collision, e.g. the CFD tag "SAP" meaning
// SAP2000 structural software vs. the simple-icons "SAP" enterprise-software
// brand, is deliberately left out). Every tag not listed here renders as a
// plain text tag, exactly like before.

import {
	siPytorch,
	siLanggraph,
	siLangchain,
	siOpencv,
	siYolo,
	siVllm,
	siHuggingface,
	siOllama,
	siPython,
	siJavascript,
	siCss,
	siFastapi,
	siReact,
	siNodedotjs,
	siNextdotjs,
	siPrefect,
	siDocker,
	siGooglecloud,
	siKubernetes,
	siLinux,
	siMongodb,
	siPostgresql,
	siRedis,
	siAutocad,
	siFreecad,
	siAnsys,
} from 'simple-icons';

export interface TagIcon {
	title: string;
	path: string;
}

const ICON_MAP: Record<string, TagIcon> = {
	PyTorch: siPytorch,
	LangGraph: siLanggraph,
	LangChain: siLangchain,
	OpenCV: siOpencv,
	YOLO: siYolo,
	vLLM: siVllm,
	'Hugging Face': siHuggingface,
	Ollama: siOllama,
	Python: siPython,
	JavaScript: siJavascript,
	CSS: siCss,
	FastAPI: siFastapi,
	React: siReact,
	'Node.js': siNodedotjs,
	'Next.js': siNextdotjs,
	Prefect: siPrefect,
	Docker: siDocker,
	'Google Cloud': siGooglecloud,
	Kubernetes: siKubernetes,
	Linux: siLinux,
	MongoDB: siMongodb,
	PostgreSQL: siPostgresql,
	Redis: siRedis,
	AutoCAD: siAutocad,
	FreeCAD: siFreecad,
	Ansys: siAnsys,
};

/** Returns the matching simple-icons glyph for a tag, or undefined when the
 * package genuinely has no icon for that exact technology. */
export function getTagIcon(tag: string): TagIcon | undefined {
	return ICON_MAP[tag];
}
