// Tiny synthesized sound effects (Web Audio, no files). Off by default:
// the visitor turns them on from the dock. Stored in localStorage 'sound'.

let ctx: AudioContext | null = null;
let enabled = false;

try {
	enabled = localStorage.getItem('sound') === '1';
} catch {
	/* storage blocked: stay muted */
}

function audio(): AudioContext | null {
	if (!enabled) return null;
	if (!ctx) {
		const Ctor = window.AudioContext;
		if (!Ctor) return null;
		ctx = new Ctor();
	}
	if (ctx.state === 'suspended') void ctx.resume();
	return ctx;
}

function tone(
	from: number,
	to: number,
	ms: number,
	type: OscillatorType = 'sine',
	gain = 0.05,
	delay = 0
): void {
	const a = audio();
	if (!a) return;
	const t0 = a.currentTime + delay / 1000;
	const osc = a.createOscillator();
	const amp = a.createGain();
	osc.type = type;
	osc.frequency.setValueAtTime(from, t0);
	osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + ms / 1000);
	amp.gain.setValueAtTime(0.0001, t0);
	amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
	amp.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
	osc.connect(amp).connect(a.destination);
	osc.start(t0);
	osc.stop(t0 + ms / 1000 + 0.02);
}

export const sound = {
	isEnabled: () => enabled,
	setEnabled(on: boolean) {
		enabled = on;
		try {
			localStorage.setItem('sound', on ? '1' : '0');
		} catch {
			/* not persisted */
		}
		if (on) sound.click();
	},
	/** Soft key tick for the terminal. */
	key() {
		tone(1800 + Math.random() * 500, 1200, 22, 'square', 0.012);
	},
	/** UI click. */
	click() {
		tone(900, 600, 45, 'triangle', 0.04);
	},
	/** Two-note chirp for a successful action. */
	ok() {
		tone(660, 660, 70, 'triangle', 0.035);
		tone(990, 990, 90, 'triangle', 0.035, 70);
	},
	/** A small rising-falling "mrrp" for petting the cat. */
	meow() {
		tone(520, 880, 120, 'sine', 0.05);
		tone(880, 600, 160, 'sine', 0.045, 110);
	},
};
