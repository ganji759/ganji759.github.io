// 3D enhancement layer for SkillsRoom.astro: a small Minecraft-inspired voxel
// world of three rooms (Tech & AI Lab, Mechanical Engineering, Community &
// Leadership) rendered with three.js into the [data-room-scene] host, with a
// mouse-orbit camera, a real 3D voxel character that walks/sits/works/
// presents depending on the station, and GSAP-driven click-to-inspect
// (camera fly + floating info panel). The <details> stations in the DOM stay
// the real, accessible controls: clicking a station's summary (keyboard or
// pointer) walks the character there and is exactly what raycasting a prop
// in the 3D scene also triggers, so both paths share one source of truth.
//
// This module lives in its own file (not inline in the component) so the
// component's loader can pull it in with a code-split dynamic import():
// three.js + gsap are the entire JS payload of the site, and the static
// namespace imports below keep rollup's tree-shaking intact inside the lazy
// chunk, which a direct dynamic import('three') would defeat.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { gsap } from 'gsap';

type Activity = 'sit' | 'work' | 'present' | 'idle';

interface InspectUI {
	panel: HTMLElement;
	body: HTMLElement;
	closeBtn: HTMLElement;
	navButtons: NodeListOf<HTMLButtonElement>;
}

export function initRoomScene(
	host: HTMLElement,
	details: NodeListOf<HTMLDetailsElement>,
	ui: InspectUI
) {
	// ---- reduced motion: same live-updating pattern used across the site.
	// Orbit dragging stays fully available under reduced motion (it is
	// direct user manipulation, not ambient motion); damping/inertia, the
	// character's idle/walk/work/present animation, and the GSAP camera-fly
	// duration all branch off this flag instead. ----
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

	type Tintable = { color: THREE.Color };
	const themedColors: Array<{ target: Tintable; token: string; lighten?: number }> = [];
	const themedFloors: Array<{
		material: THREE.MeshLambertMaterial;
		baseToken: string;
		accentToken: string;
	}> = [];

	function applyToken(target: Tintable, token: string, lighten = 0) {
		target.color.set(readToken(token));
		if (lighten > 0) target.color.lerp(new THREE.Color('#ffffff'), lighten);
	}

	function lambert(token: string): THREE.MeshLambertMaterial {
		const material = new THREE.MeshLambertMaterial();
		themedColors.push({ target: material, token });
		applyToken(material, token);
		return material;
	}

	function glow(token: string, lighten = 0): THREE.MeshBasicMaterial {
		const material = new THREE.MeshBasicMaterial();
		themedColors.push({ target: material, token, lighten });
		applyToken(material, token, lighten);
		return material;
	}

	// Small procedural voxel-block texture (a flat tint plus a sprinkle of
	// darker/lighter pixels), nearest-filtered so it reads as blocky rather
	// than smoothly shaded. Generated from real theme tokens, not a
	// downloaded/fabricated asset.
	function voxelTexture(baseHex: string, accentHex: string): THREE.CanvasTexture {
		const size = 16;
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = size;
		const ctx = canvas.getContext('2d')!;
		ctx.fillStyle = baseHex;
		ctx.fillRect(0, 0, size, size);
		ctx.fillStyle = accentHex;
		ctx.globalAlpha = 0.35;
		for (let i = 0; i < 14; i++) {
			ctx.fillRect(Math.floor(Math.random() * size), Math.floor(Math.random() * size), 1, 1);
		}
		const texture = new THREE.CanvasTexture(canvas);
		texture.magFilter = THREE.NearestFilter;
		texture.minFilter = THREE.NearestFilter;
		texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
		texture.repeat.set(6, 3);
		texture.colorSpace = THREE.SRGBColorSpace;
		return texture;
	}

	function floorMaterial(baseToken: string, accentToken: string): THREE.MeshLambertMaterial {
		const material = new THREE.MeshLambertMaterial({
			map: voxelTexture(readToken(baseToken), readToken(accentToken)),
		});
		themedFloors.push({ material, baseToken, accentToken });
		return material;
	}

	// ---- renderer / camera / orbit controls ----
	let renderer: THREE.WebGLRenderer;
	try {
		renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
	} catch {
		return;
	}
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	host.appendChild(renderer.domElement);
	host.classList.add('is-active');

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);

	const controls = new OrbitControls(camera, renderer.domElement);
	controls.enableDamping = !prefersReduced;
	controls.dampingFactor = 0.08;
	controls.enablePan = false;
	controls.minDistance = 6;
	controls.maxDistance = 34;
	controls.minPolarAngle = Math.PI * 0.15;
	controls.maxPolarAngle = Math.PI * 0.49;
	controls.target.set(-11.5, 1.2, 0);
	camera.position.set(-11.5, 9, 15);
	controls.update();

	renderer.domElement.addEventListener('pointerdown', () =>
		renderer.domElement.classList.add('is-dragging')
	);
	window.addEventListener('pointerup', () => renderer.domElement.classList.remove('is-dragging'));

	scene.add(new THREE.AmbientLight(0xffffff, 0.7));
	const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
	keyLight.position.set(10, 18, 12);
	keyLight.castShadow = true;
	keyLight.shadow.mapSize.set(1024, 1024);
	keyLight.shadow.camera.left = -22;
	keyLight.shadow.camera.right = 22;
	keyLight.shadow.camera.top = 22;
	keyLight.shadow.camera.bottom = -22;
	keyLight.shadow.camera.far = 50;
	keyLight.shadow.bias = -0.002;
	scene.add(keyLight);

	// ---- shared materials ----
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
		parent: THREE.Object3D,
		shadows = true
	): THREE.Mesh {
		const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
		mesh.position.set(x, y, z);
		if (shadows) {
			mesh.castShadow = true;
			mesh.receiveShadow = true;
		}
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
		mesh.castShadow = true;
		mesh.receiveShadow = true;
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

	function monitor(parent: THREE.Object3D, glowMat: THREE.Material = screenGlow): void {
		box(0.4, 0.04, 0.28, darkMat, 0, 1.12, 0.1, parent);
		box(0.1, 0.28, 0.1, darkMat, 0, 1.26, 0, parent);
		box(1.0, 0.62, 0.07, darkMat, 0, 1.68, 0, parent);
		box(0.88, 0.5, 0.03, glowMat, 0, 1.68, 0.045, parent);
		box(0.7, 0.04, 0.26, metalMat, 0, 1.12, 0.42, parent);
		const light = new THREE.PointLight(0xffffff, 2.6, 3.2);
		light.position.set(0, 1.8, 0.8);
		parent.add(light);
	}

	// ---- world floor spans three rooms; a color/texture break plus a raised
	// threshold strip mark each boundary instead of an occluding wall, which
	// would block the orbit camera's view into whichever room sits behind
	// it. Both ends are closed so the diorama reads as one bounded world
	// from any orbit angle. ----
	const room = new THREE.Group();
	scene.add(room);

	const techFloorMat = floorMaterial('--color-surface', '--color-background');
	const mechFloorMat = floorMaterial('--color-background-alt', '--color-border');
	const communityFloorMat = floorMaterial('--color-surface', '--color-accent-alt');

	const techFloor = box(11, 0.3, 6.5, techFloorMat, -11.5, -0.15, -0.5, room);
	const mechFloor = box(10, 0.3, 6.5, mechFloorMat, 0, -0.15, -0.5, room);
	const communityFloor = box(11, 0.3, 6.5, communityFloorMat, 11.5, -0.15, -0.5, room);
	techFloor.receiveShadow = mechFloor.receiveShadow = communityFloor.receiveShadow = true;

	const THRESHOLD_1 = -6;
	const THRESHOLD_2 = 6;
	box(0.4, 0.32, 6.5, accentMat, THRESHOLD_1, -0.13, -0.5, room);
	box(0.4, 0.32, 6.5, sageMat, THRESHOLD_2, -0.13, -0.5, room);

	box(34.4, 4.8, 0.25, wallMat, 0, 2.25, -3.2, room); // shared back wall
	box(0.25, 4.8, 6.5, wallMat, -17.2, 2.25, -0.5, room); // left wall (tech end)
	box(0.25, 4.8, 6.5, wallMat, 17.2, 2.25, -0.5, room); // right wall (community end)

	// Registry for raycasting: root Object3D -> station id, resolved by
	// walking up from whatever mesh a ray actually hits. Also records each
	// station's floor target so the character knows where to stand, and its
	// world position so the camera can fly to frame it.
	const STATION_TARGETS: Record<string, { x: number; z: number }> = {};
	const STATION_OBJECTS: Record<string, THREE.Object3D> = {};

	function registerStation(id: string, object: THREE.Object3D, standX: number, standZ: number) {
		object.userData.stationId = id;
		STATION_TARGETS[id] = { x: standX, z: standZ };
		STATION_OBJECTS[id] = object;
	}

	function resolveStationId(hit: THREE.Object3D): string | null {
		let node: THREE.Object3D | null = hit;
		while (node) {
			if (typeof node.userData.stationId === 'string') return node.userData.stationId;
			node = node.parent;
		}
		return null;
	}

	// ==================== ROOM 1: TECH & AI LAB ====================

	const windowStation = new THREE.Group();
	windowStation.position.set(-15.5, 0, 0);
	room.add(windowStation);
	registerStation('window', windowStation, -15.5, 0.5);
	box(1.7, 0.12, 0.14, woodMat, 0, 3.3, -3.05, windowStation);
	box(1.7, 0.12, 0.14, woodMat, 0, 1.5, -3.05, windowStation);
	box(0.12, 1.92, 0.14, woodMat, -0.79, 2.4, -3.05, windowStation);
	box(0.12, 1.92, 0.14, woodMat, 0.79, 2.4, -3.05, windowStation);
	box(1.46, 1.68, 0.06, paneGlow, 0, 2.4, -3.08, windowStation);
	box(0.06, 1.68, 0.1, woodMat, 0, 2.4, -3.03, windowStation);
	box(1.46, 0.06, 0.1, woodMat, 0, 2.4, -3.03, windowStation);
	const windowLight = new THREE.PointLight(0xffffff, 4, 6);
	windowLight.position.set(0, 2.4, -2.2);
	themedColors.push({ target: windowLight, token: '--color-accent', lighten: 0.35 });
	applyToken(windowLight, '--color-accent', 0.35);
	windowStation.add(windowLight);

	const desk = new THREE.Group();
	desk.position.set(-13.5, 0, -1.7);
	room.add(desk);
	registerStation('desk', desk, -13.5, 0.4);
	table(2.2, desk);
	monitor(desk);

	const robot = new THREE.Group();
	robot.position.set(-11.5, 0, -1.6);
	room.add(robot);
	registerStation('robot', robot, -11.3, 0.3);
	box(0.62, 0.34, 0.5, metalMat, 0, 0.22, 0, robot);
	box(0.52, 0.5, 0.42, paperMat, 0, 0.72, 0, robot);
	box(0.34, 0.3, 0.34, metalMat, 0, 1.13, 0, robot);
	box(0.36, 0.06, 0.06, sageGlow, 0, 1.13, 0.18, robot, false);
	cylinder(0.02, 0.24, metalMat, 0, 1.4, 0, robot);
	cylinder(0.05, 0.05, sageGlow, 0, 1.53, 0, robot);
	for (const ax of [-0.32, 0.32]) box(0.12, 0.34, 0.12, metalMat, ax, 0.7, 0, robot);
	const robotLight = new THREE.PointLight(0xffffff, 2.4, 2.6);
	robotLight.position.set(0, 1.2, 0.3);
	themedColors.push({ target: robotLight, token: '--color-accent-alt' });
	applyToken(robotLight, '--color-accent-alt');
	robot.add(robotLight);

	const serverRack = new THREE.Group();
	serverRack.position.set(-9.4, 0, -2.6);
	room.add(serverRack);
	registerStation('server-rack', serverRack, -9.4, 0.5);
	box(0.5, 1.5, 0.4, darkMat, 0, 0.75, 0, serverRack);
	for (let i = 0; i < 4; i++) {
		box(0.4, 0.05, 0.02, i % 2 ? sageGlow : screenGlow, 0, 0.3 + i * 0.3, 0.21, serverRack, false);
	}

	// ---- project wall: every real project (from projects.ts, via the
	// station data already rendered below) gets its own small monitor,
	// mounted in a grid above the desks. Grid derived from however many
	// project-* stations actually exist, so this never drifts out of sync
	// with projects.ts. ----
	const projectIds = Array.from(details)
		.map((d) => d.dataset.stationId)
		.filter((id): id is string => Boolean(id) && id!.startsWith('project-'));

	const WALL_COLS = 4;
	const wallStartX = -16.3;
	const wallStepX = 2.1;
	const wallRowsY = [3.55, 3.0, 2.45];
	projectIds.forEach((id, i) => {
		const col = i % WALL_COLS;
		const rowGroup = Math.floor(i / WALL_COLS) % wallRowsY.length;
		const px = wallStartX + col * wallStepX;
		const py = wallRowsY[rowGroup];
		const screen = new THREE.Group();
		screen.position.set(px, py, -3.05);
		room.add(screen);
		registerStation(id, screen, px, 0.6);
		box(0.5, 0.34, 0.05, darkMat, 0, 0, 0, screen);
		box(0.42, 0.26, 0.02, i % 3 === 0 ? sageGlow : screenGlow, 0, 0, 0.036, screen, false);
	});

	// decorative-only (no info, no clickable station): a plant and a small
	// hovering drone, just atmosphere.
	const plant = new THREE.Group();
	plant.position.set(-8.2, 0, -2.8);
	room.add(plant);
	box(0.3, 0.3, 0.3, woodMat, 0, 0.15, 0, plant);
	box(0.28, 0.5, 0.1, sageMat, 0, 0.55, 0, plant);
	box(0.1, 0.45, 0.28, sageMat, 0, 0.6, 0, plant);

	const drone = new THREE.Group();
	drone.position.set(-12.5, 2.6, 0.6);
	room.add(drone);
	box(0.22, 0.06, 0.22, metalMat, 0, 0, 0, drone, false);
	box(0.05, 0.02, 0.05, sageGlow, 0, -0.04, 0, drone, false);
	for (const [dx, dz] of [
		[-0.16, -0.16],
		[0.16, -0.16],
		[-0.16, 0.16],
		[0.16, 0.16],
	]) {
		cylinder(0.05, 0.015, metalMat, dx, 0.03, dz, drone);
	}

	// ==================== ROOM 2: MECHANICAL ENGINEERING ====================

	const heavyEquipment = new THREE.Group();
	heavyEquipment.position.set(-3, 0, -1.2);
	room.add(heavyEquipment);
	registerStation('heavy-equipment', heavyEquipment, -3, 0.7);
	// tracked base
	box(1.5, 0.28, 0.7, metalMat, 0, 0.14, 0, heavyEquipment);
	for (const sx of [-0.55, 0.55]) cylinder(0.16, 0.72, darkMat, sx, 0.16, 0, heavyEquipment);
	// cab
	box(0.55, 0.5, 0.55, accentMat, -0.35, 0.66, 0, heavyEquipment);
	box(0.4, 0.3, 0.02, sageGlow, -0.35, 0.7, 0.28, heavyEquipment, false); // cab window
	// boom arm (angled) with stick + bucket
	const boom = new THREE.Group();
	boom.position.set(0.1, 0.62, 0);
	boom.rotation.z = 0.5;
	heavyEquipment.add(boom);
	box(1.1, 0.16, 0.18, metalMat, 0.4, 0, 0, boom);
	const stick = new THREE.Group();
	stick.position.set(0.95, 0, 0);
	stick.rotation.z = -0.9;
	boom.add(stick);
	box(0.7, 0.13, 0.15, metalMat, 0.3, 0, 0, stick);
	const bucket = new THREE.Group();
	bucket.position.set(0.65, 0, 0);
	bucket.rotation.z = 0.6;
	stick.add(bucket);
	box(0.34, 0.28, 0.32, darkMat, 0, -0.1, 0, bucket);

	const cadComputer = new THREE.Group();
	cadComputer.position.set(0, 0, -1.7);
	room.add(cadComputer);
	registerStation('cad-computer', cadComputer, 0, 0.4);
	table(2.2, cadComputer);
	monitor(cadComputer, sageGlow);

	const smartFactory = new THREE.Group();
	smartFactory.position.set(3, 0, -1.7);
	room.add(smartFactory);
	registerStation('smart-factory', smartFactory, 3, 0.4);
	box(0.9, 1.3, 0.08, darkMat, 0, 1.0, -0.02, smartFactory);
	const dashSpots: Array<[number, number]> = [
		[-0.25, 1.4], [0.25, 1.4],
		[-0.25, 1.05], [0.25, 1.05],
		[-0.25, 0.7], [0.25, 0.7],
	];
	dashSpots.forEach(([dx, dy], i) => {
		box(0.32, 0.24, 0.02, i % 2 ? sageGlow : screenGlow, dx, dy, 0.02, smartFactory, false);
	});

	const toolCart = new THREE.Group();
	toolCart.position.set(4.6, 0, -2.6);
	room.add(toolCart);
	box(0.6, 0.5, 0.35, metalMat, 0, 0.25, 0, toolCart);
	box(0.6, 0.06, 0.35, accentMat, 0, 0.52, 0, toolCart, false);
	for (const wx of [-0.24, 0.24]) cylinder(0.08, 0.06, darkMat, wx, 0.08, 0.15, toolCart);

	// ==================== ROOM 3: COMMUNITY & LEADERSHIP ====================

	const stage = new THREE.Group();
	stage.position.set(8, 0, -1.8);
	room.add(stage);
	registerStation('stage', stage, 8, 0.7);
	box(2.2, 0.28, 1.2, woodMat, 0, 0.14, 0, stage); // stage platform
	box(0.32, 0.9, 0.32, metalMat, -0.7, 0.73, 0.2, stage); // podium
	box(0.36, 0.05, 0.36, darkMat, -0.7, 1.2, 0.2, stage);
	cylinder(0.02, 0.3, metalMat, -0.7, 1.35, 0.32, stage); // mic stand
	box(0.08, 0.08, 0.08, darkMat, -0.7, 1.5, 0.32, stage, false); // mic head
	box(1.6, 0.7, 0.04, accentMat, 0.4, 1.0, -0.58, stage, false); // banner
	const stageLight = new THREE.SpotLight(0xffffff, 3, 8, Math.PI / 6, 0.4);
	stageLight.position.set(0, 4, 1);
	stageLight.target = stage;
	themedColors.push({ target: stageLight, token: '--color-accent' });
	applyToken(stageLight, '--color-accent');
	stage.add(stageLight);

	const whiteboard = new THREE.Group();
	whiteboard.position.set(11.5, 0, 0);
	room.add(whiteboard);
	registerStation('whiteboard', whiteboard, 11.5, 0.5);
	box(1.8, 1.2, 0.06, paperMat, 0, 2.1, -3.05, whiteboard, false);
	box(1.8, 0.08, 0.08, woodMat, 0, 1.5, -3.02, whiteboard);
	for (const lx of [-0.6, -0.1, 0.4]) {
		box(0.5, 0.03, 0.01, sageMat, lx, 2.3 - Math.random() * 0.3, -3.01, whiteboard, false);
	}

	const awardsShelf = new THREE.Group();
	awardsShelf.position.set(15, 0, 0);
	room.add(awardsShelf);
	registerStation('awards-shelf', awardsShelf, 15, 0.5);
	box(2, 1.6, 0.3, woodMat, 0, 2.0, -3.0, awardsShelf);
	const badgeMats = [accentMat, sageMat, paperMat];
	const badgeSpots: Array<[number, number]> = [
		[-0.7, 2.5], [0, 2.5], [0.7, 2.5],
		[-0.7, 1.9], [0, 1.9], [0.7, 1.9],
	];
	badgeSpots.forEach(([bx, by], i) => {
		box(0.4, 0.3, 0.1, badgeMats[i % badgeMats.length], bx, by, -2.85, awardsShelf);
	});

	// decorative-only audience benches
	for (const bx of [7, 9]) {
		box(1.2, 0.32, 0.4, woodMat, bx, 0.16, 1.0, room);
	}

	// ---- projection-free camera framing: fly the orbit camera/target to a
	// position offset from a room/object, using GSAP so mid-flight input is
	// naturally interruptible (starting a new tween just retargets). ----
	function flyTo(camPos: THREE.Vector3, lookAt: THREE.Vector3, duration = 1.1) {
		const state = {
			px: camera.position.x, py: camera.position.y, pz: camera.position.z,
			tx: controls.target.x, ty: controls.target.y, tz: controls.target.z,
		};
		gsap.killTweensOf(state);
		controls.enabled = false;
		gsap.to(state, {
			px: camPos.x, py: camPos.y, pz: camPos.z,
			tx: lookAt.x, ty: lookAt.y, tz: lookAt.z,
			duration: prefersReduced ? 0.001 : duration,
			ease: 'power2.inOut',
			onUpdate: () => {
				camera.position.set(state.px, state.py, state.pz);
				controls.target.set(state.tx, state.ty, state.tz);
				controls.update();
			},
			onComplete: () => {
				controls.enabled = true;
			},
		});
	}

	const ROOM_VIEWS: Record<string, { cam: THREE.Vector3; look: THREE.Vector3 }> = {
		tech: { cam: new THREE.Vector3(-11.5, 9, 15), look: new THREE.Vector3(-11.5, 1.2, 0) },
		mechanical: { cam: new THREE.Vector3(0, 9, 15), look: new THREE.Vector3(0, 1.2, 0) },
		community: { cam: new THREE.Vector3(11.5, 9, 15), look: new THREE.Vector3(11.5, 1.2, 0) },
	};

	ui.navButtons.forEach((btn) => {
		btn.addEventListener('click', () => {
			const view = ROOM_VIEWS[btn.dataset.roomNav ?? ''];
			if (view) flyTo(view.cam, view.look, 1.3);
		});
	});

	function inspectView(object: THREE.Object3D): { cam: THREE.Vector3; look: THREE.Vector3 } {
		const p = object.position;
		return {
			cam: new THREE.Vector3(p.x + 2.6, p.y + 2.2, p.z + 4.4),
			look: new THREE.Vector3(p.x, p.y + 0.9, p.z),
		};
	}

	// ==================== the character (real 3D voxel group) ====================

	const character = new THREE.Group();
	scene.add(character);
	const legL = new THREE.Group();
	const legR = new THREE.Group();
	const armL = new THREE.Group();
	const armR = new THREE.Group();
	character.add(legL, legR);
	box(0.16, 0.5, 0.18, sageMat, 0, -0.25, 0, legL);
	box(0.16, 0.5, 0.18, sageMat, 0, -0.25, 0, legR);
	legL.position.set(-0.12, 0.5, 0);
	legR.position.set(0.12, 0.5, 0);
	box(0.46, 0.56, 0.26, accentMat, 0, 1.03, 0, character);
	character.add(armL, armR);
	box(0.12, 0.44, 0.14, sageMat, 0, -0.22, 0, armL);
	box(0.12, 0.44, 0.14, sageMat, 0, -0.22, 0, armR);
	armL.position.set(-0.31, 1.09, 0);
	armR.position.set(0.31, 1.09, 0);
	box(0.32, 0.3, 0.28, paperMat, 0, 1.46, 0, character);

	const STATION_ACTIVITY: Record<string, Activity> = {};
	details.forEach((d) => {
		const id = d.dataset.stationId;
		const activity = d.dataset.activity as Activity | undefined;
		if (id && activity) STATION_ACTIVITY[id] = activity;
	});

	let currentStation = 'desk';
	let activity: Activity = 'sit';
	character.position.set(STATION_TARGETS.desk?.x ?? -13.5, 0, STATION_TARGETS.desk?.z ?? 0.4);

	interface WalkTween {
		fromX: number;
		fromZ: number;
		toX: number;
		toZ: number;
		finalActivity: Activity;
	}
	let walking: WalkTween | null = null;
	const walkState = { t: 0 };

	function easeSpring(t: number): number {
		const c1 = 1.2;
		const c3 = c1 + 1;
		return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
	}

	function settlePose() {
		legL.rotation.x = legR.rotation.x = 0;
		armL.rotation.x = armR.rotation.x = 0;
		if (activity === 'sit') {
			legL.rotation.x = legR.rotation.x = -1.3;
		}
	}

	function walkTo(stationId: string) {
		const target = STATION_TARGETS[stationId];
		if (!target) return;
		const finalActivity = STATION_ACTIVITY[stationId] ?? 'idle';
		if (stationId === currentStation && !walking) return;
		currentStation = stationId;

		if (prefersReduced) {
			gsap.killTweensOf(walkState);
			walking = null;
			character.position.set(target.x, 0, target.z);
			activity = finalActivity;
			settlePose();
			return;
		}

		const from = { x: character.position.x, z: character.position.z };
		if (target.x !== from.x) character.rotation.y = target.x >= from.x ? Math.PI / 2 : -Math.PI / 2;
		walking = { fromX: from.x, fromZ: from.z, toX: target.x, toZ: target.z, finalActivity };
		activity = 'idle';
		gsap.killTweensOf(walkState);
		walkState.t = 0;
		gsap.to(walkState, {
			t: 1,
			duration: 1.1,
			ease: 'none',
			onUpdate: () => {
				if (!walking) return;
				const e = easeSpring(walkState.t);
				character.position.x = walking.fromX + (walking.toX - walking.fromX) * e;
				character.position.z = walking.fromZ + (walking.toZ - walking.fromZ) * e;
			},
			onComplete: () => {
				if (!walking) return;
				activity = walking.finalActivity;
				character.rotation.y = 0;
				walking = null;
				settlePose();
			},
		});
	}

	details.forEach((stationEl) => {
		stationEl.addEventListener('toggle', () => {
			if (stationEl.open && stationEl.dataset.stationId) {
				walkTo(stationEl.dataset.stationId);
			}
		});
	});

	// ==================== click-to-inspect ====================

	const raycaster = new THREE.Raycaster();
	const pointer = new THREE.Vector2();
	let dragDistance = 0;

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

	renderer.domElement.addEventListener('pointerdown', () => {
		dragDistance = 0;
	});
	renderer.domElement.addEventListener('pointermove', (event) => {
		dragDistance += Math.abs(event.movementX) + Math.abs(event.movementY);
		renderer.domElement.style.cursor = pointerToStationId(event) ? 'pointer' : 'grab';
	});

	function openInspect(stationId: string) {
		const sourceDetails = document.querySelector<HTMLDetailsElement>(
			`[data-station-id="${stationId}"]`
		);
		const sourcePanel = sourceDetails?.querySelector('.room-panel');
		if (!sourceDetails || !sourcePanel) return;
		sourceDetails.open = true; // keeps the accessible baseline in sync
		ui.body.innerHTML = sourcePanel.innerHTML;
		ui.panel.hidden = false;
		ui.panel.classList.add('is-open');
		gsap.killTweensOf(ui.panel);
		gsap.fromTo(
			ui.panel,
			{ opacity: 0, y: -8, scale: 0.97 },
			{ opacity: 1, y: 0, scale: 1, duration: prefersReduced ? 0.001 : 0.35, ease: 'back.out(1.6)' }
		);
		const object = STATION_OBJECTS[stationId];
		if (object) {
			const view = inspectView(object);
			flyTo(view.cam, view.look, 1.0);
		}
	}

	function closeInspect() {
		gsap.to(ui.panel, {
			opacity: 0,
			y: -8,
			scale: 0.97,
			duration: prefersReduced ? 0.001 : 0.22,
			ease: 'power1.in',
			onComplete: () => {
				ui.panel.hidden = true;
				ui.panel.classList.remove('is-open');
			},
		});
	}
	ui.closeBtn.addEventListener('click', closeInspect);

	renderer.domElement.addEventListener('click', (event) => {
		if (dragDistance > 6) return; // treat as an orbit drag, not a click
		const id = pointerToStationId(event);
		if (!id) return;
		openInspect(id);
	});

	// ---- keep the reduced-motion flag live (change event, not a one-time
	// read), same discipline as the component this replaced. ----
	motionQuery.addEventListener('change', (event) => {
		prefersReduced = event.matches;
		controls.enableDamping = !prefersReduced;
		if (prefersReduced && walking) {
			gsap.killTweensOf(walkState);
			const target = STATION_TARGETS[currentStation];
			walking = null;
			character.position.set(target.x, 0, target.z);
			character.rotation.y = 0;
			activity = STATION_ACTIVITY[currentStation] ?? 'idle';
			settlePose();
		}
	});

	// ---- theme changes: recolor materials/lights and regenerate the voxel
	// floor textures from the live tokens. ----
	function applyTheme() {
		themedColors.forEach(({ target, token, lighten }) => applyToken(target, token, lighten));
		themedFloors.forEach(({ material, baseToken, accentToken }) => {
			material.map?.dispose();
			material.map = voxelTexture(readToken(baseToken), readToken(accentToken));
			material.needsUpdate = true;
		});
	}
	new MutationObserver(applyTheme).observe(document.documentElement, {
		attributes: true,
		attributeFilter: ['data-theme'],
	});
	window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);

	// ---- sizing ----
	function resize() {
		const width = host.clientWidth;
		const height = host.clientHeight;
		if (!width || !height) return;
		renderer.setSize(width, height);
		camera.aspect = width / height;
		camera.updateProjectionMatrix();
	}

	if ('ResizeObserver' in window) {
		new ResizeObserver(resize).observe(host);
	} else {
		window.addEventListener('resize', resize);
	}
	resize();

	// ---- continuous render loop: orbit damping, the walk tween, and the
	// character's idle/work/present animation all need per-frame updates
	// while the scene is visible. Paused when scrolled off-screen. ----
	let inView = false;
	let rafId = 0;

	function animateCharacter(t: number) {
		if (walking) {
			const swing = Math.sin(t * 9) * 0.6;
			legL.rotation.x = swing;
			legR.rotation.x = -swing;
			armL.rotation.x = -swing;
			armR.rotation.x = swing;
			character.position.y = Math.abs(Math.sin(t * 9)) * 0.05;
			return;
		}
		character.position.y = 0;
		if (prefersReduced) return;
		switch (activity) {
			case 'idle':
				character.position.y = Math.sin(t * 1.6) * 0.02;
				break;
			case 'work':
				armR.rotation.x = -0.5 + Math.sin(t * 3.4) * 0.45;
				break;
			case 'present':
				armR.rotation.x = -0.8 + Math.sin(t * 1.8) * 0.3;
				armL.rotation.x = Math.sin(t * 1.3) * 0.15;
				break;
			case 'sit':
				// static seated pose, set once in settlePose()
				break;
		}
	}

	function frame(now: number) {
		rafId = requestAnimationFrame(frame);
		controls.update();
		animateCharacter(now / 1000);
		renderer.render(scene, camera);
	}

	const viewObserver = new IntersectionObserver(
		(entries) => {
			entries.forEach((entry) => {
				inView = entry.isIntersecting;
				if (inView && !rafId) rafId = requestAnimationFrame(frame);
				if (!inView && rafId) {
					cancelAnimationFrame(rafId);
					rafId = 0;
				}
			});
		},
		{ threshold: 0.05 }
	);
	viewObserver.observe(host);

	settlePose();
}
