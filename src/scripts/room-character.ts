// The playable voxel character: Minecraft-proportioned rig (~1.8 units tall)
// with a procedurally drawn face, hip/shoulder pivots, and walk/run/idle/
// activity animation driven per-frame from room-scene.ts. Shirt and trousers
// follow the site's live theme tokens; skin and hair are fixed (they portray
// the site's author, not the theme).
import * as THREE from 'three';
import { box, type ThemeKit } from './room-world';

export type Activity = 'sit' | 'work' | 'present' | 'idle';

const SKIN = '#7c4a2d';
const SKIN_SHADE = '#6a3d24';
const HAIR = '#171210';

function faceTexture(): THREE.CanvasTexture {
	const s = 16;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = s;
	const ctx = canvas.getContext('2d')!;
	ctx.fillStyle = SKIN;
	ctx.fillRect(0, 0, s, s);
	ctx.fillStyle = HAIR; // hairline
	ctx.fillRect(0, 0, s, 4);
	ctx.fillRect(0, 4, 2, 2);
	ctx.fillRect(14, 4, 2, 2);
	ctx.fillStyle = '#ffffff'; // eyes
	ctx.fillRect(3, 7, 3, 2);
	ctx.fillRect(10, 7, 3, 2);
	ctx.fillStyle = '#1a1210'; // pupils
	ctx.fillRect(4, 7, 2, 2);
	ctx.fillRect(11, 7, 2, 2);
	ctx.fillStyle = HAIR; // brows
	ctx.fillRect(3, 6, 3, 1);
	ctx.fillRect(10, 6, 3, 1);
	ctx.fillStyle = SKIN_SHADE; // nose
	ctx.fillRect(7, 9, 2, 2);
	ctx.fillStyle = '#4a2c1a'; // mouth
	ctx.fillRect(6, 12, 4, 1);
	const texture = new THREE.CanvasTexture(canvas);
	texture.magFilter = THREE.NearestFilter;
	texture.minFilter = THREE.NearestFilter;
	texture.colorSpace = THREE.SRGBColorSpace;
	return texture;
}

export interface CharacterRig {
	group: THREE.Group;
	/** Smoothly turn toward a heading (radians, 0 = facing +z). */
	setHeading(yaw: number, immediate?: boolean): void;
	setActivity(activity: Activity): void;
	update(
		dt: number,
		t: number,
		state: { moving: boolean; running: boolean; reduced: boolean }
	): void;
}

export function buildCharacter(kit: ThemeKit): CharacterRig {
	const skinMat = new THREE.MeshLambertMaterial({ color: SKIN });
	const hairMat = new THREE.MeshLambertMaterial({ color: HAIR });
	const shirtMat = kit.lambert('--color-accent');
	const pantsMat = kit.lambert('--color-accent-alt');
	const shoeMat = kit.lambert('--color-background');

	const group = new THREE.Group();

	// legs pivot at the hip (y 0.72)
	const legL = new THREE.Group();
	const legR = new THREE.Group();
	legL.position.set(-0.13, 0.72, 0);
	legR.position.set(0.13, 0.72, 0);
	group.add(legL, legR);
	for (const leg of [legL, legR]) {
		box(0.2, 0.6, 0.22, pantsMat, 0, -0.3, 0, leg);
		box(0.22, 0.14, 0.26, shoeMat, 0, -0.66, 0.02, leg);
	}

	// torso
	box(0.52, 0.6, 0.28, shirtMat, 0, 1.02, 0, group);
	box(0.54, 0.1, 0.3, pantsMat, 0, 0.76, 0, group); // belt line

	// arms pivot at the shoulder (y 1.26): shirt sleeve, then bare forearm
	const armL = new THREE.Group();
	const armR = new THREE.Group();
	armL.position.set(-0.35, 1.26, 0);
	armR.position.set(0.35, 1.26, 0);
	group.add(armL, armR);
	for (const arm of [armL, armR]) {
		box(0.16, 0.3, 0.18, shirtMat, 0, -0.13, 0, arm);
		box(0.15, 0.34, 0.16, skinMat, 0, -0.44, 0, arm);
	}

	// head: skin cube with the face on +z, plus a voxel hair cap
	const head = new THREE.Group();
	head.position.set(0, 1.35, 0);
	group.add(head);
	const face = faceTexture();
	const headMats = [
		skinMat, skinMat, hairMat, skinMat,
		new THREE.MeshLambertMaterial({ map: face }), skinMat,
	];
	box(0.44, 0.44, 0.44, headMats, 0, 0.22, 0, head);
	box(0.48, 0.14, 0.48, hairMat, 0, 0.42, 0, head);
	box(0.48, 0.26, 0.1, hairMat, 0, 0.28, -0.2, head);

	group.traverse((node) => {
		if (node instanceof THREE.Mesh) {
			node.castShadow = true;
			node.receiveShadow = true;
		}
	});

	// ---- animation state ----
	let activity: Activity = 'idle';
	let targetYaw = 0;
	let phase = 0;

	function setHeading(yaw: number, immediate = false) {
		targetYaw = yaw;
		if (immediate) group.rotation.y = yaw;
	}

	function setActivity(next: Activity) {
		activity = next;
	}

	function shortestAngle(from: number, to: number): number {
		let d = (to - from) % (Math.PI * 2);
		if (d > Math.PI) d -= Math.PI * 2;
		if (d < -Math.PI) d += Math.PI * 2;
		return d;
	}

	/** Ease a limb rotation toward a pose target. */
	function pose(part: THREE.Group, x: number, k: number) {
		part.rotation.x += (x - part.rotation.x) * k;
	}

	function update(
		dt: number,
		t: number,
		state: { moving: boolean; running: boolean; reduced: boolean }
	) {
		// heading: smooth shortest-path turn (snap under reduced motion)
		const turn = state.reduced ? 1 : Math.min(1, dt * 10);
		group.rotation.y += shortestAngle(group.rotation.y, targetYaw) * turn;

		const k = state.reduced ? 1 : Math.min(1, dt * 12);

		if (state.moving && !state.reduced) {
			// walk/run cycle: opposing limb swing, bounce, forward lean
			phase += dt * (state.running ? 13.5 : 8.5);
			const amp = state.running ? 1.0 : 0.62;
			const swing = Math.sin(phase) * amp;
			pose(legL, swing, 1);
			pose(legR, -swing, 1);
			pose(armL, -swing * 0.85, 1);
			pose(armR, swing * 0.85, 1);
			group.rotation.x = state.running ? 0.14 : 0.05;
			head.position.y = 1.35 + Math.abs(Math.sin(phase)) * (state.running ? 0.02 : 0.01);
			return;
		}

		group.rotation.x += (0 - group.rotation.x) * k;
		head.position.y = 1.35;

		switch (activity) {
			case 'sit':
				pose(legL, -1.45, k);
				pose(legR, -1.45, k);
				// hands forward over the keyboard, with a subtle typing bob
				pose(armL, -0.55 + (state.reduced ? 0 : Math.sin(t * 5.2) * 0.06), k);
				pose(armR, -0.55 + (state.reduced ? 0 : Math.sin(t * 5.2 + Math.PI) * 0.06), k);
				break;
			case 'work':
				pose(legL, 0, k);
				pose(legR, 0, k);
				pose(armR, -0.6 + (state.reduced ? 0 : Math.sin(t * 3.4) * 0.4), k);
				pose(armL, -0.15, k);
				break;
			case 'present':
				pose(legL, 0, k);
				pose(legR, 0, k);
				pose(armR, -1.1 + (state.reduced ? 0 : Math.sin(t * 1.8) * 0.25), k);
				pose(armL, state.reduced ? 0 : Math.sin(t * 1.3) * 0.12, k);
				break;
			default: {
				pose(legL, 0, k);
				pose(legR, 0, k);
				const sway = state.reduced ? 0 : Math.sin(t * 1.6) * 0.05;
				pose(armL, sway, k);
				pose(armR, -sway, k);
				if (!state.reduced) head.rotation.y = Math.sin(t * 0.4) * 0.18;
			}
		}
		if (activity !== 'idle') head.rotation.y += (0 - head.rotation.y) * k;
	}

	return { group, setHeading, setActivity, update };
}
