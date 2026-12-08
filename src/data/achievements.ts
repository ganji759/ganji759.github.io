// Certifications and awards: single source of truth for
// Credentials.astro.
//
// Every href is a public verification page confirmed by loading it and
// checking the recipient/course fields; names match the credential pages
// exactly (e.g. NVIDIA's "Disaster Risk Monitoring", not the shorthand).
// Certifications with no public verifier (Caterpillar) stay unlinked rather
// than pointing at login-walled pages.

export interface Certification {
	name: string;
	org: string;
	/** Public verification page for the credential. */
	href?: string;
	/** Real badge artwork (in /public), rendered as the featured credential. */
	badgeImage?: string;
	/** Small issuer tile (in /public), cropped from the real certificate or
	 * official logo asset, shown on the credential chip. */
	logo?: string;
	/** The real certificate page or badge (in /public), shown on the sliding
	 *  card. 'doc' = a certificate page, 'badge' = a badge with a clear edge. */
	image?: { src: string; kind: 'doc' | 'badge' };
}

export interface Award {
	/** Empty when the resume gives no year. */
	year: string;
	desc: string;
}

export const certifications: Certification[] = [
	{
		name: 'Speaker: MCP Dev Summit Nairobi 2026',
		org: 'Linux Foundation',
		href: 'https://www.credly.com/badges/695b9c23-054b-4dc4-b164-7b88c8662b92',
		image: { src: '/certs/mcp-dev-summit-speaker.webp', kind: 'badge' },
	},
	{
		name: 'AI Engineer for Data Scientists Associate',
		org: 'DataCamp',
		href: 'https://www.datacamp.com/certificate/AEDS0010782540038',
		badgeImage: '/badges/datacamp-ai-engineer-associate.png',
		image: { src: '/badges/datacamp-ai-engineer-associate.png', kind: 'badge' },
	},
	{
		name: 'PyTorch Ambassador',
		org: 'Linux Foundation',
		href: 'https://www.credly.com/badges/2f16b71f-232b-4cad-aaca-2290267cc48a',
		logo: '/badges/pytorch.png',
		image: { src: '/certs/pytorch-ambassador.webp', kind: 'badge' },
	},
	{
		name: 'Disaster Risk Monitoring Using Satellite Imagery',
		org: 'NVIDIA',
		href: 'https://learn.nvidia.com/certificates?id=iOmLD1lTQzKjy4wu1GR5Tg',
		logo: '/badges/nvidia.png',
		image: { src: '/certs/nvidia-disaster.webp', kind: 'doc' },
	},
	{
		name: 'Generative AI with Diffusion Models',
		org: 'NVIDIA',
		href: 'https://learn.nvidia.com/certificates?id=DqYN36mBRW-dOj4lBgK3TQ',
		logo: '/badges/nvidia.png',
		image: { src: '/certs/nvidia-diffusion.webp', kind: 'doc' },
	},
	{
		name: 'Getting Started with AI on Jetson Nano',
		org: 'NVIDIA',
		href: 'https://learn.nvidia.com/certificates?id=bioz1SUiQk6sFnoOwmtADQ',
		logo: '/badges/nvidia.png',
		image: { src: '/certs/nvidia-jetson.webp', kind: 'doc' },
	},
	{
		name: 'Getting Started with Deep Learning',
		org: 'NVIDIA',
		href: 'https://learn.nvidia.com/certificates?id=MbpCSpxcRXuisyDfa28RRw',
		logo: '/badges/nvidia.png',
		image: { src: '/certs/nvidia-dl.webp', kind: 'doc' },
	},
	{
		name: 'Claude Code 101',
		org: 'Anthropic',
		href: 'https://verify.skilljar.com/c/md3i9nuj7id2',
		logo: '/badges/anthropic.png',
		image: { src: '/certs/anthropic-claude-code.webp', kind: 'doc' },
	},
	{
		name: 'Inclusive Open Source Community Orientation (LFC102)',
		org: 'Linux Foundation',
		href: 'https://www.credly.com/badges/5463a23a-0d68-4667-878b-771fb89689cb',
		image: { src: '/certs/lf-lfc102.webp', kind: 'doc' },
	},
	{
		name: 'Machine Learning with Python',
		org: 'freeCodeCamp',
		href: 'https://www.freecodecamp.org/certification/pacy_mugisho/machine-learning-with-python-v7',
	},
	{
		name: 'Duolingo English Test: 130/160, Advanced',
		org: 'Duolingo',
		href: 'https://certs.duolingo.com/9netzm0km9zut59c',
	},
	{ name: 'Code in Place, 2026 cohort', org: 'Stanford' },
	{ name: 'Caterpillar Technician for the World', org: 'Caterpillar' },
];

export const awards: Award[] = [
	{ year: '', desc: "Africa's Top 100 AI Rising Developers" },
	{ year: '2026', desc: 'Top-10 team, Umurava AI Hackathon, Kigali, Rwanda' },
	{ year: '2022', desc: '2nd place, Deep Learning IndabaX DRC Hackathon' },
	{ year: '2019–24', desc: 'Foundation Mapon Scholarship' },
];
