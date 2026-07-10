// Static world for the walkable skills experience: three connected rooms
// (Tech & AI Lab, Mechanical Engineering warehouse, Community & Leadership
// hall) built from voxel-style boxes, plus everything the character can
// collide with, stand on, or inspect. This module owns geometry and theming
// only; movement, camera, and input live in room-scene.ts.
//
// Room layout (plan view, character-scale units where the character is ~1.8
// tall): tech x in [-26,-10], mechanical x in [-10,10], community x in
// [10,26], all z in [-8,8]. Doorways pierce the two partition walls at z=0.
import * as THREE from 'three';

// ---- theming: identical token-driven system the previous scene used; the
// scene must keep matching the site's live dark/light tokens, so every
// material is registered for recolor and floor textures are regenerated on
// theme change. Fallbacks are the canonical dark values from global.css. ----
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

type Tintable = { color: THREE.Color };

export function createThemeKit() {
	const themedColors: Array<{ target: Tintable; token: string; lighten?: number }> = [];
	const themedFloors: Array<{
		material: THREE.MeshLambertMaterial;
		baseToken: string;
		accentToken: string;
		repeatX: number;
		repeatY: number;
	}> = [];
	// Any other one-off canvas-textured material (e.g. the CAD screen) that
	// needs to redraw from live tokens on theme change but doesn't fit the
	// tiling floor pattern above.
	const themedCanvases: Array<{
		material: THREE.MeshBasicMaterial;
		redraw: () => THREE.CanvasTexture;
	}> = [];

	function readToken(name: string): string {
		const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
		return value || FALLBACKS[name];
	}

	function applyToken(target: Tintable, token: string, lighten = 0) {
		target.color.set(readToken(token));
		if (lighten > 0) target.color.lerp(new THREE.Color('#ffffff'), lighten);
	}

	function track(target: Tintable, token: string, lighten = 0) {
		themedColors.push({ target, token, lighten });
		applyToken(target, token, lighten);
	}

	function lambert(token: string): THREE.MeshLambertMaterial {
		const material = new THREE.MeshLambertMaterial();
		track(material, token);
		return material;
	}

	function glow(token: string, lighten = 0): THREE.MeshBasicMaterial {
		const material = new THREE.MeshBasicMaterial();
		track(material, token, lighten);
		return material;
	}

	// Small procedural voxel texture (flat tint plus a sprinkle of accent
	// pixels), nearest-filtered so it reads blocky, generated from live
	// theme tokens rather than any downloaded asset.
	function voxelTexture(baseHex: string, accentHex: string, repeatX: number, repeatY: number) {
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
		texture.repeat.set(repeatX, repeatY);
		texture.colorSpace = THREE.SRGBColorSpace;
		return texture;
	}

	function floorMaterial(
		baseToken: string,
		accentToken: string,
		repeatX: number,
		repeatY: number
	): THREE.MeshLambertMaterial {
		const material = new THREE.MeshLambertMaterial({
			map: voxelTexture(readToken(baseToken), readToken(accentToken), repeatX, repeatY),
		});
		themedFloors.push({ material, baseToken, accentToken, repeatX, repeatY });
		return material;
	}

	function canvasMaterial(redraw: () => THREE.CanvasTexture): THREE.MeshBasicMaterial {
		const material = new THREE.MeshBasicMaterial({ map: redraw() });
		themedCanvases.push({ material, redraw });
		return material;
	}

	function applyTheme() {
		themedColors.forEach(({ target, token, lighten }) => applyToken(target, token, lighten));
		themedFloors.forEach(({ material, baseToken, accentToken, repeatX, repeatY }) => {
			material.map?.dispose();
			material.map = voxelTexture(readToken(baseToken), readToken(accentToken), repeatX, repeatY);
			material.needsUpdate = true;
		});
		themedCanvases.forEach(({ material, redraw }) => {
			material.map?.dispose();
			material.map = redraw();
			material.needsUpdate = true;
		});
	}

	return { readToken, track, lambert, glow, floorMaterial, canvasMaterial, applyTheme };
}

export type ThemeKit = ReturnType<typeof createThemeKit>;

// ---- generic mesh helpers shared with the character module ----
export function box(
	w: number,
	h: number,
	d: number,
	material: THREE.Material | THREE.Material[],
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

export function cylinder(
	rTop: number,
	rBottom: number,
	h: number,
	material: THREE.Material,
	x: number,
	y: number,
	z: number,
	parent: THREE.Object3D
): THREE.Mesh {
	const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, 10), material);
	mesh.position.set(x, y, z);
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	parent.add(mesh);
	return mesh;
}

// ---- world contract consumed by room-scene.ts ----
export interface StationTarget {
	x: number;
	z: number;
	/** Which way the character faces on arrival (0 = +z, PI/2 = +x). */
	yaw: number;
	/** Seat/stand height override (chairs); floorHeightAt covers the stage. */
	standY?: number;
}

export interface Collider {
	minX: number;
	maxX: number;
	minZ: number;
	maxZ: number;
}

export interface World {
	group: THREE.Group;
	/** Walls that fade out when they block the camera's view of the character. */
	wallMeshes: THREE.Mesh[];
	/** Meshes a floor-click can target (floors, thresholds, stage). */
	walkables: THREE.Mesh[];
	colliders: Collider[];
	stationTargets: Record<string, StationTarget>;
	stationObjects: Record<string, THREE.Object3D>;
	roomCenters: Record<string, { x: number; z: number }>;
	bounds: Collider;
	/** X positions of the two partition doorways (door gap is at z=0). */
	doorwayXs: number[];
	floorHeightAt(x: number, z: number): number;
	updateAmbient(t: number): void;
	resolveStationId(hit: THREE.Object3D): string | null;
}

const WALL_H = 5;
const STAGE = { minX: 15, maxX: 21, minZ: -7.2, maxZ: -4.0, y: 0.5 };

export function buildWorld(kit: ThemeKit, projectIds: string[]): World {
	const group = new THREE.Group();
	const wallMeshes: THREE.Mesh[] = [];
	const walkables: THREE.Mesh[] = [];
	const colliders: Collider[] = [];
	const stationTargets: Record<string, StationTarget> = {};
	const stationObjects: Record<string, THREE.Object3D> = {};

	// ---- shared materials ----
	const woodMat = kit.lambert('--color-border');
	const metalMat = kit.lambert('--color-text-muted');
	const darkMat = kit.lambert('--color-background');
	const accentMat = kit.lambert('--color-accent');
	const sageMat = kit.lambert('--color-accent-alt');
	const paperMat = kit.lambert('--color-text');
	const surfaceMat = kit.lambert('--color-surface');
	const screenGlow = kit.glow('--color-accent');
	const sageGlow = kit.glow('--color-accent-alt');
	const paneGlow = kit.glow('--color-accent', 0.35);

	function addCollider(cx: number, cz: number, w: number, d: number) {
		colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
	}

	function registerStation(id: string, object: THREE.Object3D, stand: StationTarget) {
		object.userData.stationId = id;
		stationTargets[id] = stand;
		stationObjects[id] = object;
	}

	function resolveStationId(hit: THREE.Object3D): string | null {
		let node: THREE.Object3D | null = hit;
		while (node) {
			if (typeof node.userData.stationId === 'string') return node.userData.stationId;
			node = node.parent;
		}
		return null;
	}

	// ==================== floors ====================
	const techFloorMat = kit.floorMaterial('--color-surface', '--color-background', 7, 7);
	const mechFloorMat = kit.floorMaterial('--color-background-alt', '--color-border', 9, 7);
	const commFloorMat = kit.floorMaterial('--color-surface', '--color-accent-alt', 7, 7);

	walkables.push(box(16, 0.3, 16, techFloorMat, -18, -0.15, 0, group));
	walkables.push(box(20, 0.3, 16, mechFloorMat, 0, -0.15, 0, group));
	walkables.push(box(16, 0.3, 16, commFloorMat, 18, -0.15, 0, group));

	// doorway threshold strips (the walkable gap in each partition)
	walkables.push(box(0.6, 0.04, 3.2, accentMat, -10, 0.02, 0, group, false));
	walkables.push(box(0.6, 0.04, 3.2, sageMat, 10, 0.02, 0, group, false));

	// ==================== walls (individually faded, so each gets its own
	// tracked material clone) ====================
	function wall(w: number, h: number, d: number, x: number, y: number, z: number) {
		const material = new THREE.MeshLambertMaterial({ transparent: true, opacity: 1 });
		kit.track(material, '--color-background-alt');
		const mesh = box(w, h, d, material, x, y, z, group);
		wallMeshes.push(mesh);
		addCollider(x, z, w, d);
		return mesh;
	}

	wall(52.6, WALL_H, 0.3, 0, WALL_H / 2, -8.15); // back
	wall(52.6, WALL_H, 0.3, 0, WALL_H / 2, 8.15); // front (fades when it blocks the view)
	wall(0.3, WALL_H, 16.6, -26.15, WALL_H / 2, 0); // tech end
	wall(0.3, WALL_H, 16.6, 26.15, WALL_H / 2, 0); // community end
	// partitions with a 3.2-wide doorway centred on z=0
	for (const px of [-10, 10]) {
		wall(0.3, WALL_H, 6.4, px, WALL_H / 2, -4.8);
		wall(0.3, WALL_H, 6.4, px, WALL_H / 2, 4.8);
	}

	// ==================== small prop helpers ====================
	function table(width: number, depth: number, parent: THREE.Object3D) {
		box(width, 0.16, depth, woodMat, 0, 1.02, 0, parent);
		const lx = width / 2 - 0.16;
		const lz = depth / 2 - 0.12;
		for (const sx of [-lx, lx]) {
			for (const sz of [-lz, lz]) box(0.14, 0.94, 0.14, woodMat, sx, 0.47, sz, parent);
		}
	}

	function chair(parent: THREE.Object3D, x: number, z: number) {
		const seat = new THREE.Group();
		seat.position.set(x, 0, z);
		parent.add(seat);
		box(0.6, 0.1, 0.6, woodMat, 0, 0.5, 0, seat);
		box(0.6, 0.7, 0.1, woodMat, 0, 0.9, 0.28, seat);
		for (const sx of [-0.24, 0.24]) {
			for (const sz of [-0.24, 0.24]) box(0.08, 0.5, 0.08, darkMat, sx, 0.25, sz, seat);
		}
		return seat;
	}

	function monitor(parent: THREE.Object3D, x: number, glowMat: THREE.Material, w = 1.0) {
		box(0.44, 0.05, 0.3, darkMat, x, 1.12, 0.1, parent);
		box(0.1, 0.3, 0.1, darkMat, x, 1.27, 0, parent);
		box(w, w * 0.62, 0.07, darkMat, x, 1.72, 0, parent);
		box(w - 0.12, w * 0.62 - 0.12, 0.03, glowMat, x, 1.72, 0.045, parent, false);
	}

	function keyboard(parent: THREE.Object3D, x: number) {
		box(0.72, 0.05, 0.28, metalMat, x, 1.13, 0.42, parent);
	}

	function plant(x: number, z: number) {
		const pot = new THREE.Group();
		pot.position.set(x, 0, z);
		group.add(pot);
		box(0.36, 0.36, 0.36, woodMat, 0, 0.18, 0, pot);
		box(0.32, 0.6, 0.12, sageMat, 0, 0.68, 0, pot);
		box(0.12, 0.55, 0.32, sageMat, 0, 0.72, 0, pot);
	}

	const roomLights: THREE.PointLight[] = [];
	function hangingLamp(x: number, y: number, z: number, intensity = 6) {
		cylinder(0.02, 0.02, 0.7, darkMat, x, y + 0.5, z, group);
		cylinder(0.09, 0.28, 0.22, darkMat, x, y + 0.08, z, group);
		box(0.16, 0.05, 0.16, paneGlow, x, y - 0.05, z, group, false);
		const light = new THREE.PointLight(0xffffff, intensity, 11, 1.6);
		light.position.set(x, y - 0.2, z);
		kit.track(light, '--color-accent', 0.55);
		group.add(light);
		roomLights.push(light);
	}

	// ambient animation registries
	const blinkers: Array<{ mesh: THREE.Mesh; speed: number; offset: number }> = [];
	const crates: Array<{ mesh: THREE.Mesh; offset: number }> = [];

	// ==================== ROOM 1: TECH & AI LAB (x -26..-10) ====================
	hangingLamp(-22, 4.3, 0);
	hangingLamp(-14, 4.3, 0);

	// window on the far (tech-end) wall, glowing like daylight
	const windowStation = new THREE.Group();
	windowStation.position.set(-26, 0, 0);
	group.add(windowStation);
	registerStation('window', windowStation, { x: -24.6, z: 0, yaw: -Math.PI / 2 });
	box(0.16, 0.14, 3.0, woodMat, 0.05, 3.6, 0, windowStation);
	box(0.16, 0.14, 3.0, woodMat, 0.05, 1.5, 0, windowStation);
	box(0.16, 2.24, 0.14, woodMat, 0.05, 2.55, -1.43, windowStation);
	box(0.16, 2.24, 0.14, woodMat, 0.05, 2.55, 1.43, windowStation);
	box(0.08, 1.96, 2.72, paneGlow, 0.02, 2.55, 0, windowStation, false);
	box(0.12, 0.08, 2.72, woodMat, 0.08, 2.55, 0, windowStation);
	box(0.12, 1.96, 0.08, woodMat, 0.08, 2.55, 0, windowStation);
	const windowLight = new THREE.PointLight(0xffffff, 9, 10, 1.6);
	windowLight.position.set(-25, 2.6, 0);
	kit.track(windowLight, '--color-accent', 0.35);
	group.add(windowLight);

	// desk station: L-desk with two monitors, keyboard, mug, and a chair the
	// character actually sits in
	const desk = new THREE.Group();
	desk.position.set(-22.5, 0, -5.5);
	group.add(desk);
	registerStation('desk', desk, { x: -22.5, z: -4.3, yaw: Math.PI, standY: 0.55 });
	table(3.0, 1.3, desk);
	monitor(desk, -0.7, screenGlow, 1.05);
	monitor(desk, 0.55, sageGlow, 0.85);
	keyboard(desk, -0.1);
	cylinder(0.07, 0.06, 0.14, accentMat, 1.15, 1.17, 0.3, desk); // mug
	chair(desk, 0, 1.2);
	addCollider(-22.5, -5.5, 3.2, 1.5);
	box(4.2, 0.02, 3.2, surfaceMat, -22.5, 0.012, -4.4, group, false); // rug

	// robot station on a service platform
	const robot = new THREE.Group();
	robot.position.set(-17.5, 0, -5.8);
	group.add(robot);
	registerStation('robot', robot, { x: -17.5, z: -4.1, yaw: Math.PI });
	cylinder(1.0, 1.1, 0.16, metalMat, 0, 0.08, 0, robot);
	box(0.8, 0.5, 0.66, metalMat, 0, 0.45, 0, robot);
	box(0.66, 0.72, 0.54, paperMat, 0, 1.06, 0, robot);
	box(0.3, 0.3, 0.06, sageGlow, 0, 1.1, 0.28, robot, false); // chest ring
	box(0.44, 0.4, 0.44, metalMat, 0, 1.62, 0, robot);
	box(0.46, 0.09, 0.08, sageGlow, 0, 1.66, 0.2, robot, false); // eye band
	cylinder(0.025, 0.025, 0.3, metalMat, 0, 1.97, 0, robot);
	cylinder(0.06, 0.06, 0.06, sageGlow, 0, 2.14, 0, robot);
	for (const ax of [-0.42, 0.42]) {
		box(0.14, 0.5, 0.16, metalMat, ax, 1.16, 0, robot);
		box(0.12, 0.12, 0.3, darkMat, ax, 0.88, 0.12, robot);
	}
	addCollider(-17.5, -5.8, 2.2, 2.2);

	// server rack row against the tech-side partition
	const serverRack = new THREE.Group();
	serverRack.position.set(-10.7, 0, -4);
	group.add(serverRack);
	registerStation('server-rack', serverRack, { x: -12.3, z: -4, yaw: Math.PI / 2 });
	for (const rz of [-1.5, 0, 1.5]) {
		box(0.7, 2.2, 1.3, darkMat, 0, 1.1, rz, serverRack);
		for (let i = 0; i < 5; i++) {
			const led = box(
				0.03,
				0.07,
				1.0,
				i % 2 ? sageGlow : screenGlow,
				-0.37,
				0.35 + i * 0.42,
				rz,
				serverRack,
				false
			);
			blinkers.push({ mesh: led, speed: 1.5 + i * 0.9, offset: rz * 3 + i });
		}
	}
	addCollider(-10.7, -4, 1.0, 4.6);

	// project wall: one monitor per real project from projects.ts, in a grid
	// on the back wall; count comes from the DOM so it never drifts.
	const WALL_COLS = 4;
	const wallStartX = -24.6;
	const wallStepX = 3.0;
	const wallRowsY = [3.95, 3.05, 2.15];
	// Columns 1 and 2 (x -21.6, -18.6) sit directly behind the desk and
	// robot's collision footprints -- standing at the natural close offset
	// (z -6.3, 1.45 in front of the wall) would land inside those colliders
	// and permanently strand the character approaching from open floor.
	// Verified with a static route/endpoint checker against every column;
	// pulling those two back to z -3.9 clears both with margin, while 0 and
	// 3 keep the tight offset since they're already clear.
	const wallStandZ = [-6.3, -3.9, -3.9, -6.3];
	projectIds.forEach((id, i) => {
		const col = i % WALL_COLS;
		const px = wallStartX + col * wallStepX;
		const py = wallRowsY[Math.floor(i / WALL_COLS) % wallRowsY.length];
		const screen = new THREE.Group();
		screen.position.set(px, py, -7.75);
		group.add(screen);
		registerStation(id, screen, { x: px, z: wallStandZ[col], yaw: Math.PI });
		box(1.5, 0.95, 0.08, darkMat, 0, 0, 0, screen);
		box(1.34, 0.79, 0.03, i % 3 === 0 ? sageGlow : screenGlow, 0, 0, 0.06, screen, false);
	});

	// decor: bookshelf, plants, hovering drone
	const shelf = new THREE.Group();
	shelf.position.set(-24.4, 0, 7.4);
	group.add(shelf);
	box(1.8, 2.2, 0.4, woodMat, 0, 1.1, 0, shelf);
	for (const sy of [0.55, 1.15, 1.75]) {
		let bx = -0.7;
		const bookMats = [accentMat, sageMat, paperMat, metalMat];
		for (let i = 0; i < 6; i++) {
			box(0.14, 0.36, 0.24, bookMats[(i + sy * 10) % 4 | 0], bx, sy + 0.19, 0.02, shelf);
			bx += 0.24;
		}
	}
	addCollider(-24.4, 7.4, 2.0, 0.7);
	plant(-25.2, -7.2);
	plant(-11.5, 7.2);

	const drone = new THREE.Group();
	drone.position.set(-15, 2.8, 0.5);
	group.add(drone);
	box(0.3, 0.09, 0.3, metalMat, 0, 0, 0, drone, false);
	box(0.08, 0.03, 0.08, sageGlow, 0, -0.06, 0, drone, false);
	for (const [dx, dz] of [
		[-0.22, -0.22],
		[0.22, -0.22],
		[-0.22, 0.22],
		[0.22, 0.22],
	]) {
		cylinder(0.07, 0.07, 0.02, metalMat, dx, 0.05, dz, drone);
	}

	// ==================== ROOM 2: MECHANICAL WAREHOUSE (x -10..10) ====================
	// steel roof trusses give the warehouse height without a view-blocking ceiling
	for (const tx of [-6, 0, 6]) box(0.25, 0.3, 16, metalMat, tx, 5.4, 0, group);
	for (const tz of [-4, 4]) box(19.6, 0.25, 0.3, metalMat, 0, 5.7, tz, group);
	hangingLamp(-4, 4.9, 0, 7);
	hangingLamp(4, 4.9, 0, 7);

	// heavy equipment: a proper excavator on a hazard-marked service bay
	const heavyEquipment = new THREE.Group();
	heavyEquipment.position.set(-4.5, 0, -3.8);
	group.add(heavyEquipment);
	registerStation('heavy-equipment', heavyEquipment, { x: -4.5, z: -0.9, yaw: Math.PI });
	for (const tz of [-0.75, 0.75]) {
		box(3.0, 0.55, 0.8, darkMat, 0, 0.32, tz, heavyEquipment);
		for (const wx of [-1.1, -0.37, 0.37, 1.1]) {
			cylinder(0.22, 0.22, 0.9, metalMat, wx, 0.32, tz, heavyEquipment).rotation.x =
				Math.PI / 2;
		}
	}
	box(2.4, 0.3, 1.9, metalMat, 0, 0.75, 0, heavyEquipment); // deck
	box(1.15, 1.15, 1.15, accentMat, -0.6, 1.5, 0.35, heavyEquipment); // cab
	box(0.8, 0.6, 0.04, sageGlow, -0.6, 1.62, 0.94, heavyEquipment, false); // cab glass
	box(1.1, 0.9, 1.5, accentMat, 0.65, 1.35, 0, heavyEquipment); // engine housing
	const boom = new THREE.Group();
	boom.position.set(-1.1, 1.35, -0.3);
	boom.rotation.z = -0.55;
	heavyEquipment.add(boom);
	box(2.2, 0.3, 0.32, accentMat, -1.0, 0, 0, boom);
	const stick = new THREE.Group();
	stick.position.set(-2.1, 0, 0);
	stick.rotation.z = 1.0;
	boom.add(stick);
	box(1.5, 0.24, 0.28, accentMat, -0.65, 0, 0, stick);
	const bucket = new THREE.Group();
	bucket.position.set(-1.35, 0, 0);
	bucket.rotation.z = -0.6;
	stick.add(bucket);
	box(0.6, 0.5, 0.6, darkMat, -0.2, -0.15, 0, bucket);
	addCollider(-4.5, -3.8, 4.6, 3.4);
	// hazard border around the bay
	box(5.4, 0.02, 0.22, accentMat, -4.5, 0.012, -1.7, group, false);
	box(5.4, 0.02, 0.22, accentMat, -4.5, 0.012, -5.9, group, false);
	for (const [cx, cz] of [
		[-1.8, -1.4],
		[-7.2, -0.8],
		[2.4, -1.2],
	]) {
		cylinder(0.01, 0.22, 0.5, accentMat, cx, 0.25, cz, group);
	}

	// decorative car on a two-post lift (the "cars" corner of the shop).
	// Shifted 0.5 left of its original x=5.5: at 5.5 its (radius-padded)
	// collider reached x=7.85, swallowing the cad-computer station's stand
	// point at (7.6, -4.8) and permanently stranding the character against
	// this collider's edge whenever that station was the nav target.
	const carLift = new THREE.Group();
	carLift.position.set(5.0, 0, -4.5);
	group.add(carLift);
	for (const px of [-1.6, 1.6]) box(0.3, 2.5, 0.3, metalMat, px, 1.25, 0, carLift);
	for (const px of [-1.2, 1.2]) box(0.9, 0.12, 1.6, metalMat, px, 1.3, 0, carLift);
	box(2.6, 0.5, 1.3, sageMat, 0, 1.68, 0, carLift); // body
	box(1.4, 0.42, 1.1, sageMat, -0.1, 2.12, 0, carLift); // cabin
	box(1.2, 0.3, 1.02, darkMat, -0.1, 2.1, 0, carLift, false); // windows
	for (const [wx, wz] of [
		[-0.85, -0.6],
		[0.85, -0.6],
		[-0.85, 0.6],
		[0.85, 0.6],
	]) {
		cylinder(0.28, 0.28, 0.2, darkMat, wx, 1.42, wz, carLift).rotation.x = Math.PI / 2;
	}
	addCollider(5.0, -4.5, 4.0, 2.2);

	// decorative diesel engine block on a stand (the Caterpillar years)
	const engine = new THREE.Group();
	engine.position.set(1.2, 0, -6.3);
	group.add(engine);
	for (const sx of [-0.45, 0.45]) box(0.12, 0.9, 0.7, metalMat, sx, 0.45, 0, engine);
	box(1.0, 0.8, 0.7, metalMat, 0, 1.3, 0, engine);
	box(0.9, 0.2, 0.6, darkMat, 0, 1.8, 0, engine);
	for (const px of [-0.3, -0.1, 0.1, 0.3]) cylinder(0.06, 0.06, 0.22, darkMat, px, 2.0, 0, engine);
	cylinder(0.09, 0.09, 0.5, accentMat, 0.55, 1.55, 0.2, engine).rotation.z = Math.PI / 2.4;
	addCollider(1.2, -6.3, 1.4, 1.1);

	// decorative voxel aircraft hanging from the trusses
	const aircraft = new THREE.Group();
	aircraft.position.set(0, 4.1, 2.5);
	group.add(aircraft);
	box(2.4, 0.4, 0.44, paperMat, 0, 0, 0, aircraft);
	box(0.36, 0.36, 0.4, accentMat, 1.35, 0, 0, aircraft); // nose
	box(0.06, 0.5, 0.5, metalMat, 1.56, 0, 0, aircraft, false); // prop
	box(0.9, 0.34, 3.0, paperMat, 0.2, 0.06, 0, aircraft); // wings
	box(0.5, 0.4, 1.1, paperMat, -1.05, 0.2, 0, aircraft); // tail
	box(0.4, 0.5, 0.08, accentMat, -1.15, 0.4, 0, aircraft);
	for (const wx of [-0.7, 0.7]) cylinder(0.015, 0.015, 1.3, metalMat, wx, 0.75, 0, aircraft);

	// CAD workstation with a wireframe part on screen
	const cadComputer = new THREE.Group();
	cadComputer.position.set(7.6, 0, -6.0);
	group.add(cadComputer);
	registerStation('cad-computer', cadComputer, { x: 7.6, z: -4.8, yaw: Math.PI, standY: 0.55 });
	table(2.6, 1.3, cadComputer);
	const cadScreen = new THREE.Mesh(
		new THREE.BoxGeometry(1.38, 0.86, 0.03),
		kit.canvasMaterial(() => cadWireframeTexture(kit))
	);
	box(0.5, 0.05, 0.32, darkMat, 0, 1.12, 0.1, cadComputer);
	box(0.12, 0.32, 0.12, darkMat, 0, 1.28, 0, cadComputer);
	box(1.5, 0.98, 0.07, darkMat, 0, 1.78, 0, cadComputer);
	cadScreen.position.set(0, 1.78, 0.045);
	cadComputer.add(cadScreen);
	keyboard(cadComputer, 0);
	chair(cadComputer, 0, 1.2);
	addCollider(7.6, -6.0, 2.8, 1.5);

	// smart-factory station: dashboard wall + a running conveyor
	const smartFactory = new THREE.Group();
	smartFactory.position.set(9.8, 0, 3.5);
	group.add(smartFactory);
	registerStation('smart-factory', smartFactory, { x: 8.3, z: 3.5, yaw: Math.PI / 2 });
	box(0.1, 1.9, 3.0, darkMat, 0, 2.1, 0, smartFactory);
	const dashSpots: Array<[number, number]> = [
		[-1.0, 2.7], [0, 2.7], [1.0, 2.7],
		[-1.0, 1.9], [0, 1.9], [1.0, 1.9],
	];
	dashSpots.forEach(([dz, dy], i) => {
		const screen = box(
			0.04,
			0.6,
			0.8,
			i % 2 ? sageGlow : screenGlow,
			-0.08,
			dy,
			dz,
			smartFactory,
			false
		);
		if (i % 3 === 0) blinkers.push({ mesh: screen, speed: 0.8, offset: i * 2 });
	});
	const conveyor = new THREE.Group();
	conveyor.position.set(7.0, 0, 5.9);
	group.add(conveyor);
	box(3.6, 0.22, 0.9, darkMat, 0, 0.62, 0, conveyor);
	for (const lx of [-1.5, 0, 1.5]) {
		for (const lz of [-0.32, 0.32]) box(0.12, 0.55, 0.12, metalMat, lx, 0.28, lz, conveyor);
	}
	for (let i = 0; i < 3; i++) {
		const crate = box(0.46, 0.46, 0.46, woodMat, -1.4 + i * 1.2, 0.96, 0, conveyor);
		crates.push({ mesh: crate, offset: i * 1.2 });
	}
	addCollider(7.0, 5.9, 3.8, 1.2);

	// tool pegboard, parts shelving, oil drums
	const pegboard = new THREE.Group();
	pegboard.position.set(-8.5, 0, -7.7);
	group.add(pegboard);
	box(2.4, 1.5, 0.08, woodMat, 0, 2.2, 0, pegboard);
	for (let i = 0; i < 6; i++) {
		box(0.1, 0.4, 0.06, metalMat, -0.9 + i * 0.36, 2.35 - (i % 2) * 0.4, 0.07, pegboard, false);
	}
	const shelving = new THREE.Group();
	shelving.position.set(-6.5, 0, 7.2);
	group.add(shelving);
	for (const sx of [-1.4, 1.4]) box(0.14, 2.4, 0.6, metalMat, sx, 1.2, 0, shelving);
	for (const sy of [0.7, 1.5, 2.3]) box(3.0, 0.1, 0.6, metalMat, 0, sy, 0, shelving);
	for (const [bx, by] of [
		[-0.9, 0.98], [0.1, 0.98], [1.0, 0.98],
		[-0.5, 1.78], [0.7, 1.78],
	]) {
		box(0.5, 0.45, 0.5, woodMat, bx, by, 0, shelving);
	}
	addCollider(-6.5, 7.2, 3.2, 0.9);
	cylinder(0.35, 0.35, 0.95, accentMat, -8.8, 0.48, 3.5, group);
	cylinder(0.35, 0.35, 0.95, metalMat, -8.2, 0.48, 4.5, group);
	addCollider(-8.5, 4.0, 1.4, 1.8);

	// ==================== ROOM 3: COMMUNITY HALL (x 10..26) ====================
	hangingLamp(14.5, 4.4, 0);
	hangingLamp(21.5, 4.4, 0);

	// stage with podium, banner backdrop, and projector screen
	const stage = new THREE.Group();
	stage.position.set(18, 0, -5.6);
	group.add(stage);
	// Stand point kept 1.2 off the podium's x (17.4 sat only 0.1 clear of its
	// padded collider -- any departure angle immediately re-clipped it).
	registerStation('stage', stage, { x: 18.6, z: -5.2, yaw: 0 });
	const platform = box(6, 0.5, 3.2, woodMat, 0, 0.25, 0, stage);
	walkables.push(platform);
	box(1.2, 0.25, 0.5, woodMat, 0, 0.125, 1.85, stage); // step
	box(0.55, 1.05, 0.4, metalMat, -1.5, 1.02, 0.4, stage); // podium
	box(0.62, 0.06, 0.46, darkMat, -1.5, 1.57, 0.4, stage);
	cylinder(0.02, 0.02, 0.34, metalMat, -1.5, 1.76, 0.52, stage);
	box(0.09, 0.09, 0.09, darkMat, -1.5, 1.94, 0.52, stage, false); // mic
	addCollider(16.5, -5.2, 0.9, 0.7); // podium only; the platform is walkable
	box(5.2, 1.7, 0.06, accentMat, 18, 3.0, -7.7, group, false); // banner
	box(1.7, 0.5, 0.04, paperMat, 16.2, 3.35, -7.66, group, false);
	box(2.7, 1.7, 0.08, darkMat, 22.6, 2.7, -7.68, group); // screen frame
	box(2.5, 1.5, 0.03, paperMat, 22.6, 2.7, -7.62, group, false);
	const stageSpot = new THREE.SpotLight(0xffffff, 60, 14, Math.PI / 5, 0.45, 1.4);
	stageSpot.position.set(18, 5.2, -1.5);
	stageSpot.target = stage;
	kit.track(stageSpot, '--color-accent', 0.3);
	group.add(stageSpot);

	// audience benches, two columns with a centre aisle
	for (const bx of [16.1, 19.9]) {
		for (const bz of [-1.2, 0.8, 2.8]) {
			const bench = new THREE.Group();
			bench.position.set(bx, 0, bz);
			group.add(bench);
			box(2.6, 0.12, 0.55, woodMat, 0, 0.45, 0, bench);
			box(2.6, 0.55, 0.1, woodMat, 0, 0.75, 0.3, bench);
			for (const lx of [-1.1, 1.1]) box(0.12, 0.45, 0.45, darkMat, lx, 0.22, 0, bench);
			addCollider(bx, bz, 2.8, 0.85);
		}
	}
	box(5, 0.02, 3.4, surfaceMat, 18, 0.011, -1.6, group, false); // rug before the stage

	// whiteboard on the community-side partition
	const whiteboard = new THREE.Group();
	whiteboard.position.set(10.2, 0, -3);
	group.add(whiteboard);
	registerStation('whiteboard', whiteboard, { x: 11.7, z: -3, yaw: -Math.PI / 2 });
	box(0.08, 1.4, 2.2, paperMat, 0.1, 2.1, 0, whiteboard, false);
	box(0.1, 0.08, 2.2, woodMat, 0.12, 1.38, 0, whiteboard);
	for (const [lz, ly] of [
		[-0.6, 2.5], [-0.1, 2.3], [0.5, 2.45],
		[-0.4, 1.95], [0.3, 1.8],
	]) {
		box(0.02, 0.04, 0.7, ly > 2 ? sageMat : accentMat, 0.15, ly, lz, whiteboard, false);
	}
	for (const [nz, ny] of [
		[0.85, 2.6], [-0.9, 2.2],
	]) {
		box(0.03, 0.18, 0.18, paneGlow, 0.15, ny, nz, whiteboard, false);
	}

	// awards cabinet on the community end wall
	const awardsShelf = new THREE.Group();
	awardsShelf.position.set(25.6, 0, 0.5);
	group.add(awardsShelf);
	registerStation('awards-shelf', awardsShelf, { x: 24.2, z: 0.5, yaw: Math.PI / 2 });
	box(0.5, 2.2, 2.6, woodMat, 0, 1.1, 0, awardsShelf);
	for (const sy of [0.75, 1.45]) box(0.4, 0.06, 2.4, darkMat, -0.08, sy, 0, awardsShelf);
	const trophySpots: Array<[number, number]> = [
		[-0.8, 0.81], [0, 0.81], [0.8, 0.81],
		[-0.5, 1.51], [0.5, 1.51],
	];
	trophySpots.forEach(([tz, ty], i) => {
		if (i % 2 === 0) {
			box(0.2, 0.08, 0.2, woodMat, -0.12, ty + 0.04, tz, awardsShelf);
			cylinder(0.1, 0.06, 0.24, accentMat, -0.12, ty + 0.2, tz, awardsShelf);
		} else {
			box(0.05, 0.28, 0.22, i % 4 === 1 ? sageGlow : paneGlow, -0.12, ty + 0.16, tz, awardsShelf, false);
		}
	});
	addCollider(25.6, 0.5, 0.9, 2.8);

	// decor: plants, a flyer table
	plant(11, 7.2);
	plant(25.2, 7.2);
	plant(11, -7.2);
	const flyerTable = new THREE.Group();
	flyerTable.position.set(24.8, 0, 6.8);
	group.add(flyerTable);
	box(1.4, 0.1, 0.8, woodMat, 0, 0.72, 0, flyerTable);
	for (const lx of [-0.55, 0.55]) box(0.1, 0.68, 0.6, woodMat, lx, 0.36, 0, flyerTable);
	box(0.4, 0.04, 0.3, paperMat, -0.3, 0.79, 0.1, flyerTable, false);
	box(0.4, 0.06, 0.3, accentMat, 0.25, 0.8, -0.1, flyerTable, false);
	addCollider(24.8, 6.8, 1.6, 1.0);

	// ==================== world queries & ambient life ====================
	function floorHeightAt(x: number, z: number): number {
		if (x > STAGE.minX && x < STAGE.maxX && z > STAGE.minZ && z < STAGE.maxZ) return STAGE.y;
		return 0;
	}

	function updateAmbient(t: number) {
		blinkers.forEach((b) => {
			b.mesh.visible = Math.sin(t * b.speed + b.offset) > -0.35;
		});
		drone.position.y = 2.8 + Math.sin(t * 1.4) * 0.15;
		drone.position.x = -15 + Math.sin(t * 0.5) * 1.2;
		drone.position.z = 0.5 + Math.cos(t * 0.4) * 0.9;
		drone.rotation.y = t * 0.6;
		aircraft.rotation.z = Math.sin(t * 0.5) * 0.04;
		aircraft.position.y = 4.1 + Math.sin(t * 0.8) * 0.05;
		crates.forEach((c) => {
			c.mesh.position.x = -1.7 + ((t * 0.45 + c.offset) % 3.4);
		});
	}

	return {
		group,
		wallMeshes,
		walkables,
		colliders,
		stationTargets,
		stationObjects,
		roomCenters: {
			tech: { x: -18, z: 0.8 },
			mechanical: { x: 0, z: 1.5 },
			community: { x: 18, z: 4.6 },
		},
		bounds: { minX: -25.6, maxX: 25.6, minZ: -7.6, maxZ: 7.6 },
		doorwayXs: [-10, 10],
		floorHeightAt,
		updateAmbient,
		resolveStationId,
	};
}

// CAD monitor content: a procedural wireframe part over a grid. Drawn dark
// regardless of theme (a CAD viewport is dark in both site themes).
function cadWireframeTexture(kit: ThemeKit): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 64;
	canvas.height = 40;
	const ctx = canvas.getContext('2d')!;
	ctx.fillStyle = '#10151a';
	ctx.fillRect(0, 0, 64, 40);
	ctx.strokeStyle = '#243039';
	ctx.lineWidth = 1;
	for (let x = 0; x <= 64; x += 8) {
		ctx.beginPath();
		ctx.moveTo(x + 0.5, 0);
		ctx.lineTo(x + 0.5, 40);
		ctx.stroke();
	}
	for (let y = 0; y <= 40; y += 8) {
		ctx.beginPath();
		ctx.moveTo(0, y + 0.5);
		ctx.lineTo(64, y + 0.5);
		ctx.stroke();
	}
	ctx.strokeStyle = kit.readToken('--color-accent-alt');
	ctx.beginPath(); // isometric-ish block with a bore
	ctx.moveTo(18, 26);
	ctx.lineTo(30, 32);
	ctx.lineTo(46, 24);
	ctx.lineTo(34, 18);
	ctx.closePath();
	ctx.moveTo(18, 26);
	ctx.lineTo(18, 16);
	ctx.lineTo(30, 22);
	ctx.lineTo(30, 32);
	ctx.moveTo(30, 22);
	ctx.lineTo(46, 14);
	ctx.lineTo(46, 24);
	ctx.moveTo(34, 18);
	ctx.lineTo(34, 8);
	ctx.lineTo(18, 16);
	ctx.stroke();
	ctx.strokeStyle = kit.readToken('--color-accent');
	ctx.beginPath();
	ctx.ellipse(38, 16, 4, 2, 0, 0, Math.PI * 2);
	ctx.stroke();
	const texture = new THREE.CanvasTexture(canvas);
	texture.magFilter = THREE.NearestFilter;
	texture.minFilter = THREE.NearestFilter;
	texture.colorSpace = THREE.SRGBColorSpace;
	return texture;
}
