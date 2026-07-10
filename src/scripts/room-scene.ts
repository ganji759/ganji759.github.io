// 3D enhancement layer for SkillsRoom.astro: a small low-poly workspace room
// rendered with three.js into the [data-room-scene] host above the station
// grid. Purely decorative (aria-hidden, pointer-events: none): the <details>
// stations stay the only interactive controls, and this layer just listens to
// their native toggle events to walk a blocky character between stations.
//
// This module lives in its own file (not inline in the component) so the
// component's loader can pull it in with a code-split dynamic import():
// three.js is the entire JS payload of the site (~130 KB gzipped), and the
// static namespace import below keeps rollup's tree-shaking of three intact
// inside the lazy chunk, which a direct dynamic import('three') would defeat.
import * as THREE from 'three';

export function initRoomScene(host: HTMLElement, details: NodeListOf<HTMLDetailsElement>) {
	// ---- reduced motion: same live-updating pattern as the retired
	// network-diagram script. Everything animated (walk tween, idle bob)
	// branches off this flag, and the change listener below keeps it in
	// sync so flipping the OS setting mid-visit takes effect immediately. ----
	const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
	let prefersReduced = motionQuery.matches;

	// ---- palette: read the site's real design tokens off :root so the
	// scene matches whichever theme (dark/light) is active. Fallbacks are
	// the canonical dark values from global.css, not invented colors. ----
	const FALLBACKS: Record<string, string> = {
		'--color-accent': '#e08a3c',
		'--color-accent-alt': '#7fa88b',
		'--color-background': '#0f1317',
		'--color-background-alt': '#151b21',
		'--color-surface': '#1b232b',
		'--color-border': '#2a343e',
		'--color-text': '#e9e6df',
		'--color-text-muted': '#98a2ab',
	};

	function readToken(name: string): string {
		const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
		return value || FALLBACKS[name];
	}

	// Registry of theme-aware colors so a data-theme flip (or the system
	// scheme changing) can recolor every material/light in place.
	type Tintable = { color: THREE.Color };
	const themed: Array<{ target: Tintable; token: string; lighten?: number }> = [];

	function applyToken(target: Tintable, token: string, lighten = 0) {
		target.color.set(readToken(token));
		if (lighten > 0) target.color.lerp(new THREE.Color('#ffffff'), lighten);
	}

	function lambert(token: string): THREE.MeshLambertMaterial {
		const material = new THREE.MeshLambertMaterial();
		themed.push({ target: material, token });
		applyToken(material, token);
		return material;
	}

	// Unlit "glow" material for the monitor screen and window pane.
	function glow(token: string, lighten = 0): THREE.MeshBasicMaterial {
		const material = new THREE.MeshBasicMaterial();
		themed.push({ target: material, token, lighten });
		applyToken(material, token, lighten);
		return material;
	}

	// ---- renderer / camera: fixed isometric-style orthographic view. The
	// loader's webglAvailable() probe can pass while real context creation
	// still fails (e.g. GPU context exhaustion), so bail back to the
	// accessible station grid instead of throwing uncaught. ----
	let renderer: THREE.WebGLRenderer;
	try {
		renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
	} catch {
		return;
	}
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	host.appendChild(renderer.domElement);
	host.classList.add('is-active');

	const scene = new THREE.Scene();
	const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
	camera.position.set(12, 10, 12);
	camera.lookAt(0, 1.2, 0);

	scene.add(new THREE.AmbientLight(0xffffff, 0.85));
	const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
	keyLight.position.set(6, 10, 7);
	scene.add(keyLight);

	// ---- shared materials (one per token keeps the draw state small) ----
	const floorMat = lambert('--color-surface');
	const wallMat = lambert('--color-background-alt');
	const woodMat = lambert('--color-border');
	const metalMat = lambert('--color-text-muted');
	const darkMat = lambert('--color-background');
	const accentMat = lambert('--color-accent');
	const sageMat = lambert('--color-accent-alt');
	const paperMat = lambert('--color-text');
	const screenGlow = glow('--color-accent');
	const paneGlow = glow('--color-accent', 0.35);

	function box(
		w: number,
		h: number,
		d: number,
		material: THREE.Material,
		x: number,
		y: number,
		z: number,
		parent: THREE.Object3D
	): THREE.Mesh {
		const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
		mesh.position.set(x, y, z);
		parent.add(mesh);
		return mesh;
	}

	function cylinder(
		r: number,
		h: number,
		material: THREE.Material,
		x: number,
		y: number,
		z: number,
		parent: THREE.Object3D
	): THREE.Mesh {
		const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), material);
		mesh.position.set(x, y, z);
		parent.add(mesh);
		return mesh;
	}

	function table(width: number, parent: THREE.Object3D): void {
		box(width, 0.16, 1.3, woodMat, 0, 1.02, 0, parent);
		const lx = width / 2 - 0.16;
		for (const sx of [-lx, lx]) {
			for (const sz of [-0.5, 0.5]) {
				box(0.14, 0.94, 0.14, woodMat, sx, 0.47, sz, parent);
			}
		}
	}

	// ---- the room shell ----
	const room = new THREE.Group();
	scene.add(room);
	box(15, 0.3, 6.5, floorMat, 0, -0.15, -0.5, room); // floor slab
	box(15, 4.6, 0.25, wallMat, 0, 2.15, -3.2, room); // back wall
	box(0.25, 4.6, 6.5, wallMat, -7.6, 2.15, -0.5, room); // left wall

	// ---- station 1: workbench (mechanical engineering) ----
	const workbench = new THREE.Group();
	workbench.position.set(-5, 0, -1.7);
	room.add(workbench);
	table(2.6, workbench);
	// engine-block-like box with three piston stubs
	box(0.75, 0.45, 0.55, metalMat, -0.5, 1.33, 0, workbench);
	for (const px of [-0.72, -0.5, -0.28]) {
		cylinder(0.09, 0.2, darkMat, px, 1.62, 0, workbench);
	}
	// flat gear: low-segment cylinder plus six teeth
	const gear = new THREE.Group();
	gear.position.set(0.55, 1.16, 0.15);
	workbench.add(gear);
	cylinder(0.26, 0.1, metalMat, 0, 0, 0, gear);
	for (let i = 0; i < 6; i++) {
		const angle = (i / 6) * Math.PI * 2;
		const tooth = box(0.12, 0.1, 0.1, metalMat, Math.cos(angle) * 0.3, 0, Math.sin(angle) * 0.3, gear);
		tooth.rotation.y = -angle;
	}
	// wrench: handle plus head
	const wrench = new THREE.Group();
	wrench.position.set(0.1, 1.13, -0.35);
	wrench.rotation.y = 0.6;
	workbench.add(wrench);
	box(0.5, 0.05, 0.1, metalMat, 0, 0, 0, wrench);
	box(0.16, 0.05, 0.2, metalMat, 0.31, 0, 0, wrench);

	// ---- station 2: desk with glowing monitor (AI/ML practice) ----
	const desk = new THREE.Group();
	desk.position.set(-1.7, 0, -1.7);
	room.add(desk);
	table(2.4, desk);
	box(0.4, 0.04, 0.28, darkMat, 0, 1.12, 0.1, desk); // monitor base
	box(0.1, 0.28, 0.1, darkMat, 0, 1.26, 0, desk); // monitor stand
	box(1.0, 0.62, 0.07, darkMat, 0, 1.68, 0, desk); // bezel
	box(0.88, 0.5, 0.03, screenGlow, 0, 1.68, 0.045, desk); // glowing screen
	box(0.7, 0.04, 0.26, metalMat, 0, 1.12, 0.42, desk); // keyboard
	const screenLight = new THREE.PointLight(0xffffff, 3, 3.5);
	screenLight.position.set(0, 1.8, 0.8);
	themed.push({ target: screenLight, token: '--color-accent' });
	applyToken(screenLight, '--color-accent');
	desk.add(screenLight);

	// ---- station 3: corkboard with pinned project cards ----
	const corkboard = new THREE.Group();
	corkboard.position.set(1.7, 0, 0);
	room.add(corkboard);
	box(2.3, 1.5, 0.08, woodMat, 0, 2.3, -3.02, corkboard);
	const cardMats = [accentMat, sageMat, paperMat];
	const cardSpots: Array<[number, number]> = [
		[-0.7, 2.66], [0, 2.72], [0.7, 2.6],
		[-0.65, 2.12], [0.05, 2.02], [0.72, 2.1],
	];
	cardSpots.forEach(([cx, cy], i) => {
		box(0.36, 0.28, 0.04, cardMats[i % cardMats.length], cx, cy, -2.95, corkboard);
	});

	// ---- station 4: window with warm light (contact) ----
	const windowStation = new THREE.Group();
	windowStation.position.set(5, 0, 0);
	room.add(windowStation);
	box(1.7, 0.12, 0.14, woodMat, 0, 3.3, -3.05, windowStation); // frame top
	box(1.7, 0.12, 0.14, woodMat, 0, 1.5, -3.05, windowStation); // frame bottom
	box(0.12, 1.92, 0.14, woodMat, -0.79, 2.4, -3.05, windowStation); // frame left
	box(0.12, 1.92, 0.14, woodMat, 0.79, 2.4, -3.05, windowStation); // frame right
	box(1.46, 1.68, 0.06, paneGlow, 0, 2.4, -3.08, windowStation); // warm pane
	box(0.06, 1.68, 0.1, woodMat, 0, 2.4, -3.03, windowStation); // vertical mullion
	box(1.46, 0.06, 0.1, woodMat, 0, 2.4, -3.03, windowStation); // horizontal mullion
	const windowLight = new THREE.PointLight(0xffffff, 4, 6);
	windowLight.position.set(0, 2.4, -2.2);
	themed.push({ target: windowLight, token: '--color-accent', lighten: 0.35 });
	applyToken(windowLight, '--color-accent', 0.35);
	windowStation.add(windowLight);

	// ---- the character: simple blocky humanoid, no rigging ----
	const character = new THREE.Group();
	scene.add(character);
	box(0.16, 0.5, 0.18, sageMat, -0.12, 0.25, 0, character); // left leg
	box(0.16, 0.5, 0.18, sageMat, 0.12, 0.25, 0, character); // right leg
	box(0.46, 0.56, 0.26, accentMat, 0, 0.81, 0, character); // torso
	box(0.12, 0.44, 0.14, sageMat, -0.31, 0.85, 0, character); // left arm
	box(0.12, 0.44, 0.14, sageMat, 0.31, 0.85, 0, character); // right arm
	box(0.32, 0.3, 0.28, paperMat, 0, 1.28, 0, character); // head

	// Fixed floor coordinates the character walks between; keyed by the
	// data-station-id values already on the accessible <summary> controls.
	const STATION_POS: Record<string, { x: number; z: number }> = {
		workbench: { x: -5, z: 0.1 },
		desk: { x: -1.7, z: 0.1 },
		corkboard: { x: 1.7, z: 0.1 },
		window: { x: 5, z: 0.1 },
	};

	let currentStation = 'desk';
	character.position.set(STATION_POS.desk.x, 0, STATION_POS.desk.z);

	// ---- walk tween state ----
	interface WalkTween {
		fromX: number;
		fromZ: number;
		toX: number;
		toZ: number;
		start: number;
		duration: number;
	}
	let tween: WalkTween | null = null;

	// Overshoot easing echoing the site's --ease-spring token
	// (cubic-bezier(0.34, 1.56, 0.64, 1)); CSS easings cannot drive WebGL
	// transforms, so this is the equivalent ease-out-back curve.
	function easeSpring(t: number): number {
		const c1 = 1.2;
		const c3 = c1 + 1;
		return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
	}

	function walkTo(stationId: string) {
		const target = STATION_POS[stationId];
		if (!target || stationId === currentStation) return;
		currentStation = stationId;
		if (prefersReduced) {
			// No animated transition: place the character at the station.
			tween = null;
			character.position.set(target.x, 0, target.z);
			character.rotation.set(0, 0, 0);
			renderOnce();
			return;
		}
		tween = {
			fromX: character.position.x,
			fromZ: character.position.z,
			toX: target.x,
			toZ: target.z,
			start: performance.now(),
			duration: 1000,
		};
		startLoop();
	}

	details.forEach((station) => {
		station.addEventListener('toggle', () => {
			if (station.open && station.dataset.stationId) {
				walkTo(station.dataset.stationId);
			}
		});
	});

	// ---- animation loop: runs only while motion is allowed AND the scene
	// is on screen; single frames are rendered on demand otherwise. ----
	let rafId = 0;
	let inView = false;

	function renderOnce() {
		renderer.render(scene, camera);
	}

	function frame(now: number) {
		rafId = 0;
		if (!host.isConnected) return; // element left the DOM: stop cleanly
		const t = now / 1000;

		if (tween) {
			const p = Math.min((now - tween.start) / tween.duration, 1);
			const e = easeSpring(p);
			character.position.x = tween.fromX + (tween.toX - tween.fromX) * e;
			character.position.z = tween.fromZ + (tween.toZ - tween.fromZ) * e;
			// step bounce plus a lean into the direction of travel
			character.position.y = Math.abs(Math.sin(p * Math.PI * 4)) * 0.07;
			const dir = tween.toX >= tween.fromX ? 1 : -1;
			character.rotation.y = Math.sin(p * Math.PI) * 0.4 * dir;
			character.rotation.z = 0;
			if (p >= 1) {
				tween = null;
				character.position.y = 0;
				character.rotation.y = 0;
			}
		} else {
			// idle bob and sway so the scene never looks frozen
			character.position.y = 0.02 + Math.sin(t * 2.1) * 0.035;
			character.rotation.y = Math.sin(t * 0.9) * 0.05;
			character.rotation.z = Math.sin(t * 1.4) * 0.015;
		}

		renderer.render(scene, camera);
		if (!prefersReduced && inView) rafId = requestAnimationFrame(frame);
	}

	function startLoop() {
		if (!rafId && !prefersReduced && inView) rafId = requestAnimationFrame(frame);
	}

	function stopLoop() {
		if (rafId) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
	}

	const viewObserver = new IntersectionObserver(
		(entries) => {
			entries.forEach((entry) => {
				inView = entry.isIntersecting;
				if (inView) startLoop();
				else stopLoop();
			});
		},
		{ threshold: 0.05 }
	);
	viewObserver.observe(host);

	// ---- keep the reduced-motion flag live (change event, not a one-time
	// read), same discipline as the component this replaced. ----
	motionQuery.addEventListener('change', (event) => {
		prefersReduced = event.matches;
		if (prefersReduced) {
			stopLoop();
			tween = null;
			const target = STATION_POS[currentStation];
			character.position.set(target.x, 0, target.z);
			character.rotation.set(0, 0, 0);
			renderOnce();
		} else {
			startLoop();
		}
	});

	// ---- theme changes: recolor materials/lights from the live tokens. ----
	function applyTheme() {
		themed.forEach(({ target, token, lighten }) => applyToken(target, token, lighten));
		if (!rafId) renderOnce();
	}
	new MutationObserver(applyTheme).observe(document.documentElement, {
		attributes: true,
		attributeFilter: ['data-theme'],
	});
	window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);

	// ---- sizing: fit the orthographic frustum to the host's aspect. ----
	function resize() {
		const width = host.clientWidth;
		const height = host.clientHeight;
		if (!width || !height) return;
		renderer.setSize(width, height);
		const aspect = width / height;
		// wide hosts fix the vertical extent; narrow hosts fix the
		// horizontal extent so the whole room always stays in frame
		const frustumWidth = Math.max(17.5, 9.5 * aspect);
		const frustumHeight = frustumWidth / aspect;
		camera.left = -frustumWidth / 2;
		camera.right = frustumWidth / 2;
		camera.top = frustumHeight / 2;
		camera.bottom = -frustumHeight / 2;
		camera.updateProjectionMatrix();
		if (!rafId) renderOnce();
	}

	if ('ResizeObserver' in window) {
		new ResizeObserver(resize).observe(host);
	} else {
		window.addEventListener('resize', resize);
	}

	resize();
	renderOnce();
	startLoop();
}
