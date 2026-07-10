// Certifications and awards: single source of truth, shared by
// Achievements.astro and the Community & Leadership room station.

export interface Certification {
	name: string;
	org: string;
}

export interface Award {
	year: string;
	desc: string;
}

export const certifications: Certification[] = [
	{ name: 'PyTorch Ambassador', org: 'Linux Foundation' },
	{ name: 'AI Engineer for Data Scientists Associate', org: 'DataCamp' },
	{ name: 'Disaster Monitoring Using Satellite Imagery', org: 'NVIDIA' },
	{ name: 'Generative AI', org: 'NVIDIA' },
	{ name: 'Getting Started with AI on Jetson Nano', org: 'NVIDIA' },
	{ name: 'Getting Started with Deep Learning', org: 'NVIDIA' },
	{ name: 'Caterpillar Technician for the World', org: 'Caterpillar' },
];

export const awards: Award[] = [
	{ year: '2026', desc: 'Top-10 team, Umurava AI Hackathon, Kigali, Rwanda' },
	{ year: '2022', desc: '2nd place, Deep Learning IndabaX DRC Hackathon' },
	{ year: '2019–24', desc: 'Foundation Mapon Scholarship' },
];
