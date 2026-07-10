// 3D enhancement layer for SkillsRoom.astro: a small low-poly world of two
// rooms (Tech & AI, Mechanical Engineering) rendered with three.js into the
// [data-room-scene] host, plus a real 2D character (a plain DOM/SVG element,
// styled off this site's live CSS custom properties) that walks between
// stations. The <details> stations in the DOM stay the real, accessible
// controls: clicking a station's summary (keyboard or pointer) walks the
// character there and opens its content panel. Clicking a prop directly in
// the 3D scene raycasts back to the matching station and activates the same
// summary, so both paths share one source of truth.
//
// This module lives in its own file (not inline in the component) so the
// component's loader can pull it in with a code-split dynamic import():
// three.js is the entire JS payload of the site (~130 KB gzipped), and the
// static namespace import below keeps rollup's tree-shaking of three intact
// inside the lazy chunk, which a direct dynamic import('three') would defeat.
import * as THREE from 'three';

type Activity = 'sit' | 'work' | 'idle';

export function initRoomScene(
	host: HTMLElement,
	characterEl: HTMLElement,
	details: NodeListOf<HTMLDetailsElement>
) {
	// ---- reduced motion: same live-updating pattern used across the site.
	// Everything animated (walk tween, idle/work CSS loops on the character)
	// branches off this flag, and the change listener below keeps it in sync
	// so flipping the OS setting mid-visit takes effect immediately. ----
	const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
	let prefersReduced = motionQuery.matches;

	// ---- palette: read the site's real design tokens off :root so the scene
	// matches whichever theme (dark/light) is active. Fallbacks are the
	// canonical dark values from global.css, not invented colors. ----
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

	// Unlit "glow" material for screens and the window pane.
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
	const LOOK_AT = new THREE.Vector3(-1, 1.2, 0);
	camera.position.set(11, 11.2, 12);
	camera.lookAt(LOOK_AT);

	scene.add(new THREE.AmbientLight(0xffffff, 0.85));
	const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
	keyLight.position.set(6, 10, 7);
	scene.add(keyLight);

	// ---- shared materials (one per token keeps the draw state small) ----
	const floorMat = lambert('--color-surface');
	const floorMatAlt = lambert('--color-background-alt');
	const wallMat = lambert('--color-background-alt');
	const woodMat = lambert('--color-border');
	const metalMat = lambert('--color-text-muted');
	const darkMat = lambert('--color-background');
	const accentMat = lambert('--color-accent');
	const sageMat = lambert('--color-accent-alt');
	const paperMat = lambert('--color-text');
	const screenGlow = glow('--color-accent');
	const sageGlow = glow('--color-accent-alt');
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

	// ---- the floor + back wall span both rooms; a color break plus a raised
	// threshold strip mark the boundary instead of an occluding dividing
	// wall, which would block the isometric view of whichever room sits
	// behind it. ----
	const DOORWAY_X = -1;
	const room = new THREE.Group();
	scene.add(room);
	box(11, 0.3, 6.5, floorMat, -6.5, -0.15, -0.5, room); // tech room floor
	box(11.5, 0.3, 6.5, floorMatAlt, 5, -0.15, -0.5, room); // mechanical room floor
	box(0.4, 0.32, 6.5, accentMat, DOORWAY_X, -0.13, -0.5, room); // threshold strip
	box(21.5, 4.6, 0.25, wallMat, -0.75, 2.15, -3.2, room); // shared back wall
	box(0.25, 4.6, 6.5, wallMat, -11.6, 2.15, -0.5, room); // left wall (tech room end)

	// Registry for raycasting: root Object3D -> station id, resolved by
	// walking up from whatever mesh a ray actually hits.
	function registerStation(id: string, object: THREE.Object3D) {
		object.userData.stationId = id;
	}

	function resolveStationId(hit: THREE.Object3D): string | null {
		let node: THREE.Object3D | null = hit;
		while (node) {
			if (typeof node.userData.stationId === 'string') return node.userData.stationId;
			node = node.parent;
		}
		return null;
	}

	// ==================== TECH & AI ROOM ====================

	// ---- window (contact) ----
	const windowStation = new THREE.Group();
	windowStation.position.set(-9.5, 0, 0);
	room.add(windowStation);
	registerStation('window', windowStation);
	box(1.7, 0.12, 0.14, woodMat, 0, 3.3, -3.05, windowStation);
	box(1.7, 0.12, 0.14, woodMat, 0, 1.5, -3.05, windowStation);
	box(0.12, 1.92, 0.14, woodMat, -0.79, 2.4, -3.05, windowStation);
	box(0.12, 1.92, 0.14, woodMat, 0.79, 2.4, -3.05, windowStation);
	box(1.46, 1.68, 0.06, paneGlow, 0, 2.4, -3.08, windowStation);
	box(0.06, 1.68, 0.1, woodMat, 0, 2.4, -3.03, windowStation);
	box(1.46, 0.06, 0.1, woodMat, 0, 2.4, -3.03, windowStation);
	const windowLight = new THREE.PointLight(0xffffff, 4, 6);
	windowLight.position.set(0, 2.4, -2.2);
	themed.push({ target: windowLight, token: '--color-accent', lighten: 0.35 });
	applyToken(windowLight, '--color-accent', 0.35);
	windowStation.add(windowLight);

	// ---- desk with glowing monitor (AI/ML practice) ----
	const desk = new THREE.Group();
	desk.position.set(-7, 0, -1.7);
	room.add(desk);
	registerStation('desk', desk);
	table(2.2, desk);
	box(0.4, 0.04, 0.28, darkMat, 0, 1.12, 0.1, desk);
	box(0.1, 0.28, 0.1, darkMat, 0, 1.26, 0, desk);
	box(1.0, 0.62, 0.07, darkMat, 0, 1.68, 0, desk);
	box(0.88, 0.5, 0.03, screenGlow, 0, 1.68, 0.045, desk);
	box(0.7, 0.04, 0.26, metalMat, 0, 1.12, 0.42, desk);
	const deskLight = new THREE.PointLight(0xffffff, 3, 3.5);
	deskLight.position.set(0, 1.8, 0.8);
	themed.push({ target: deskLight, token: '--color-accent' });
	applyToken(deskLight, '--color-accent');
	desk.add(deskLight);

	// ---- robot (AI / ML engineering): blocky body on treads, glowing eye,
	// a small server rack beside it for company, decoration only. ----
	const robot = new THREE.Group();
	robot.position.set(-4.5, 0, -1.6);
	room.add(robot);
	registerStation('robot', robot);
	box(0.62, 0.34, 0.5, metalMat, 0, 0.22, 0, robot); // tread base
	box(0.52, 0.5, 0.42, paperMat, 0, 0.72, 0, robot); // torso
	box(0.34, 0.3, 0.34, metalMat, 0, 1.13, 0, robot); // head
	box(0.36, 0.06, 0.06, sageGlow, 0, 1.13, 0.18, robot); // eye visor, glowing
	const antenna = cylinder(0.02, 0.24, metalMat, 0, 1.4, 0, robot);
	antenna.position.y = 1.4;
	cylinder(0.05, 0.05, sageGlow, 0, 1.53, 0, robot); // antenna tip
	for (const ax of [-0.32, 0.32]) {
		box(0.12, 0.34, 0.12, metalMat, ax, 0.7, 0, robot); // arms
	}
	const robotLight = new THREE.PointLight(0xffffff, 2.4, 2.6);
	robotLight.position.set(0, 1.2, 0.3);
	themed.push({ target: robotLight, token: '--color-accent-alt' });
	applyToken(robotLight, '--color-accent-alt');
	robot.add(robotLight);
	// server rack: decorative, not a separate station
	const rack = new THREE.Group();
	rack.position.set(-3.4, 0, -2.6);
	room.add(rack);
	box(0.5, 1.5, 0.4, darkMat, 0, 0.75, 0, rack);
	for (let i = 0; i < 4; i++) {
		box(0.4, 0.05, 0.02, i % 2 ? sageGlow : screenGlow, 0, 0.3 + i * 0.3, 0.21, rack);
	}

	// ---- corkboard with pinned project cards ----
	const corkboard = new THREE.Group();
	corkboard.position.set(-2, 0, 0);
	room.add(corkboard);
	registerStation('corkboard', corkboard);
	box(2.3, 1.5, 0.08, woodMat, 0, 2.3, -3.02, corkboard);
	const cardMats = [accentMat, sageMat, paperMat];
	const cardSpots: Array<[number, number]> = [
		[-0.7, 2.66], [0, 2.72], [0.7, 2.6],
		[-0.65, 2.12], [0.05, 2.02], [0.72, 2.1],
	];
	cardSpots.forEach(([cx, cy], i) => {
		box(0.36, 0.28, 0.04, cardMats[i % cardMats.length], cx, cy, -2.95, corkboard);
	});

	// ==================== MECHANICAL ENGINEERING ROOM ====================

	// ---- CAD computer (CAD & drafting) ----
	const cadComputer = new THREE.Group();
	cadComputer.position.set(2, 0, -1.7);
	room.add(cadComputer);
	registerStation('cad-computer', cadComputer);
	table(2.2, cadComputer);
	box(0.4, 0.04, 0.28, darkMat, 0, 1.12, 0.1, cadComputer);
	box(0.1, 0.28, 0.1, darkMat, 0, 1.26, 0, cadComputer);
	box(1.0, 0.62, 0.07, darkMat, 0, 1.68, 0, cadComputer);
	box(0.88, 0.5, 0.03, sageGlow, 0, 1.68, 0.045, cadComputer); // drafting-view screen
	box(0.7, 0.04, 0.26, metalMat, 0, 1.12, 0.42, cadComputer);
	const cadLight = new THREE.PointLight(0xffffff, 3, 3.5);
	cadLight.position.set(0, 1.8, 0.8);
	themed.push({ target: cadLight, token: '--color-accent-alt' });
	applyToken(cadLight, '--color-accent-alt');
	cadComputer.add(cadLight);

	// ---- engine (mechanical engineering foundation): the workbench with an
	// engine block, pistons, a gear, and a wrench. ----
	const engine = new THREE.Group();
	engine.position.set(4.5, 0, -1.7);
	room.add(engine);
	registerStation('engine', engine);
	table(2.6, engine);
	box(0.75, 0.45, 0.55, metalMat, -0.5, 1.33, 0, engine);
	for (const px of [-0.72, -0.5, -0.28]) {
		cylinder(0.09, 0.2, darkMat, px, 1.62, 0, engine);
	}
	const gear = new THREE.Group();
	gear.position.set(0.55, 1.16, 0.15);
	engine.add(gear);
	cylinder(0.26, 0.1, metalMat, 0, 0, 0, gear);
	for (let i = 0; i < 6; i++) {
		const angle = (i / 6) * Math.PI * 2;
		const tooth = box(0.12, 0.1, 0.1, metalMat, Math.cos(angle) * 0.3, 0, Math.sin(angle) * 0.3, gear);
		tooth.rotation.y = -angle;
	}
	const wrench = new THREE.Group();
	wrench.position.set(0.1, 1.13, -0.35);
	wrench.rotation.y = 0.6;
	engine.add(wrench);
	box(0.5, 0.05, 0.1, metalMat, 0, 0, 0, wrench);
	box(0.16, 0.05, 0.2, metalMat, 0.31, 0, 0, wrench);

	// ---- aircraft (simulation & analysis): a small stylized fuselage,
	// wings, and tail fin. ----
	const aircraft = new THREE.Group();
	aircraft.position.set(7, 0, -1.5);
	room.add(aircraft);
	registerStation('aircraft', aircraft);
	box(1.6, 0.32, 0.32, metalMat, 0, 0.9, 0, aircraft); // fuselage
	box(0.3, 0.28, 0.28, paperMat, 0.75, 0.9, 0, aircraft); // nose cone block
	box(1.5, 0.06, 0.36, sageMat, 0, 0.94, 0, aircraft); // wing
	box(0.05, 0.05, 0.05, darkMat, 0.55, 0.9, 0, aircraft); // cockpit hint
	box(0.32, 0.34, 0.05, sageMat, -0.75, 1.06, 0, aircraft); // tail fin
	for (const stand of [-0.6, 0.4]) {
		box(0.06, 0.55, 0.06, metalMat, stand, 0.32, 0, aircraft); // display stand legs
	}

	// ---- car (decorative only, not a clickable station) ----
	const car = new THREE.Group();
	car.position.set(9.6, 0, -1.6);
	room.add(car);
	box(1.6, 0.4, 0.7, accentMat, 0, 0.42, 0, car); // body
	box(0.9, 0.34, 0.66, darkMat, -0.05, 0.78, 0, car); // cabin
	for (const wx of [-0.55, 0.55]) {
		for (const wz of [-0.34, 0.34]) {
			cylinder(0.18, 0.14, darkMat, wx, 0.2, wz, car).rotation.z = Math.PI / 2;
		}
	}

	// ---- projection: convert a world (x, z) floor position to a pixel
	// {left, top} within the host, so the 2D DOM character can be placed
	// exactly where a point on the 3D floor renders on screen. ----
	function project(x: number, y: number, z: number): { left: number; top: number } {
		const v = new THREE.Vector3(x, y, z).project(camera);
		const width = host.clientWidth;
		const height = host.clientHeight;
		return {
			left: (v.x * 0.5 + 0.5) * width,
			top: (1 - (v.y * 0.5 + 0.5)) * height,
		};
	}

	// ---- room labels: floating, decorative, purely visual context for the
	// two rooms. Positioned above each room's back wall the same way as the
	// character, recomputed on resize. ----
	function makeLabel(text: string): HTMLDivElement {
		const el = document.createElement('div');
		el.className = 'room-scene-label';
		el.textContent = text;
		el.setAttribute('aria-hidden', 'true');
		host.appendChild(el);
		return el;
	}
	const techLabel = makeLabel('Tech & AI');
	const mechLabel = makeLabel('Mechanical Engineering');

	function positionLabels() {
		const tech = project(-6, 4.1, -3.2);
		const mech = project(5.5, 4.1, -3.2);
		techLabel.style.transform = `translate(${tech.left}px, ${tech.top}px)`;
		mechLabel.style.transform = `translate(${mech.left}px, ${mech.top}px)`;
	}

	// ==================== the character (2D DOM/SVG element) ====================

	const STATION_POS: Record<string, { x: number; z: number }> = {
		window: { x: -9.5, z: 0.4 },
		desk: { x: -7, z: 0.4 },
		robot: { x: -4.3, z: 0.3 },
		corkboard: { x: -2, z: 0.6 },
		'cad-computer': { x: 2, z: 0.4 },
		engine: { x: 4.5, z: 0.4 },
		aircraft: { x: 7, z: 0.5 },
	};

	const ACTIVITY_BY_STATION: Record<string, Activity> = {};
	details.forEach((d) => {
		const id = d.dataset.stationId;
		const activity = d.dataset.activity as Activity | undefined;
		if (id && activity) ACTIVITY_BY_STATION[id] = activity;
	});

	let currentStation = 'desk';
	let charX = STATION_POS.desk.x;
	let charZ = STATION_POS.desk.z;
	let facing = 1;

	function placeCharacter(x: number, z: number) {
		const { left, top } = project(x, 0, z);
		characterEl.style.transform = `translate(${left}px, ${top}px) scaleX(${facing})`;
	}

	function setActivity(activity: Activity) {
		characterEl.dataset.state = activity;
	}

	interface WalkTween {
		fromX: number;
		fromZ: number;
		toX: number;
		toZ: number;
		start: number;
		duration: number;
		targetStation: string;
	}
	let tween: WalkTween | null = null;

	// Overshoot easing echoing the site's --ease-spring token
	// (cubic-bezier(0.34, 1.56, 0.64, 1)); CSS easings cannot drive this
	// screen-space walk directly since it is recomputed via 3D projection
	// each frame, so this is the equivalent ease-out-back curve.
	function easeSpring(t: number): number {
		const c1 = 1.2;
		const c3 = c1 + 1;
		return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
	}

	function stepTween(now: number) {
		if (!tween) return;
		const p = Math.min((now - tween.start) / tween.duration, 1);
		const e = easeSpring(p);
		charX = tween.fromX + (tween.toX - tween.fromX) * e;
		charZ = tween.fromZ + (tween.toZ - tween.fromZ) * e;
		placeCharacter(charX, charZ);
		if (p >= 1) {
			const finished = tween.targetStation;
			tween = null;
			setActivity(ACTIVITY_BY_STATION[finished] ?? 'idle');
			return;
		}
		requestAnimationFrame(stepTween);
	}

	function walkTo(stationId: string) {
		const target = STATION_POS[stationId];
		if (!target) return;
		if (stationId === currentStation && !tween) return;
		currentStation = stationId;
		if (target.x !== charX) facing = target.x >= charX ? 1 : -1;

		if (prefersReduced) {
			tween = null;
			charX = target.x;
			charZ = target.z;
			placeCharacter(charX, charZ);
			setActivity(ACTIVITY_BY_STATION[stationId] ?? 'idle');
			return;
		}

		characterEl.dataset.state = 'walking';
		tween = {
			fromX: charX,
			fromZ: charZ,
			toX: target.x,
			toZ: target.z,
			start: performance.now(),
			duration: 1000,
			targetStation: stationId,
		};
		requestAnimationFrame(stepTween);
	}

	details.forEach((stationEl) => {
		stationEl.addEventListener('toggle', () => {
			if (stationEl.open && stationEl.dataset.stationId) {
				walkTo(stationEl.dataset.stationId);
			}
		});
	});

	// ---- click-to-inspect: raycast the 3D props directly and activate the
	// matching station's real <summary>, so a click on the object itself and
	// a click on the accessible label do exactly the same thing. ----
	const raycaster = new THREE.Raycaster();
	const pointer = new THREE.Vector2();

	function pointerToStationId(event: PointerEvent): string | null {
		const rect = renderer.domElement.getBoundingClientRect();
		pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
		pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
		raycaster.setFromCamera(pointer, camera);
		const hits = raycaster.intersectObjects(room.children, true);
		for (const hit of hits) {
			const id = resolveStationId(hit.object);
			if (id) return id;
		}
		return null;
	}

	renderer.domElement.addEventListener('click', (event) => {
		const id = pointerToStationId(event);
		if (!id) return;
		const target = document.querySelector<HTMLDetailsElement>(`[data-station-id="${id}"]`);
		target?.querySelector('summary')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
	});

	renderer.domElement.addEventListener('pointermove', (event) => {
		renderer.domElement.style.cursor = pointerToStationId(event) ? 'pointer' : 'default';
	});

	// ---- keep the reduced-motion flag live (change event, not a one-time
	// read), same discipline as the component this replaced. ----
	motionQuery.addEventListener('change', (event) => {
		prefersReduced = event.matches;
		if (prefersReduced && tween) {
			const target = STATION_POS[tween.targetStation];
			tween = null;
			charX = target.x;
			charZ = target.z;
			placeCharacter(charX, charZ);
			setActivity(ACTIVITY_BY_STATION[currentStation] ?? 'idle');
		}
	});

	// ---- theme changes: recolor materials/lights from the live tokens. The
	// 2D character needs no equivalent: it is styled directly with
	// var(--color-*) in CSS. ----
	function applyTheme() {
		themed.forEach(({ target, token, lighten }) => applyToken(target, token, lighten));
		renderOnce();
	}
	new MutationObserver(applyTheme).observe(document.documentElement, {
		attributes: true,
		attributeFilter: ['data-theme'],
	});
	window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);

	// ---- sizing: fit the orthographic frustum to the host's aspect, then
	// re-render once and reposition the character/labels at their current
	// spots (their world coordinates haven't changed, only the projection). ----
	function resize() {
		const width = host.clientWidth;
		const height = host.clientHeight;
		if (!width || !height) return;
		renderer.setSize(width, height);
		const aspect = width / height;
		const frustumWidth = Math.max(26, 13 * aspect);
		const frustumHeight = frustumWidth / aspect;
		camera.left = -frustumWidth / 2;
		camera.right = frustumWidth / 2;
		camera.top = frustumHeight / 2;
		camera.bottom = -frustumHeight / 2;
		camera.updateProjectionMatrix();
		renderOnce();
		placeCharacter(charX, charZ);
		positionLabels();
	}

	function renderOnce() {
		renderer.render(scene, camera);
	}

	if ('ResizeObserver' in window) {
		new ResizeObserver(resize).observe(host);
	} else {
		window.addEventListener('resize', resize);
	}

	resize();
	setActivity(ACTIVITY_BY_STATION.desk ?? 'idle');
}
