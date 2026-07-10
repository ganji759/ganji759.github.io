// Walkable 3D layer for SkillsRoom.astro: a third-person voxel character you
// drive through three connected rooms with WASD/arrow keys (hold Shift to
// run) or by clicking/tapping where to go; clicking a station prop walks the
// character over and opens the floating inspect panel on arrival. The camera
// is a follow camera with full 360-degree drag-orbit and scroll zoom; walls
// that get between the camera and the character fade out so the view is
// never blocked.
//
// The <details> stations in the DOM remain the real, accessible controls:
// opening one (keyboard or pointer) walks the character to that station, and
// the floating panel only ever clones content from those panels, so both
// paths share one source of truth. World geometry lives in room-world.ts and
// the character rig in room-character.ts; this module owns input, movement,
// camera, and interaction.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { gsap } from 'gsap';
import { createThemeKit, buildWorld } from './room-world';
import { buildCharacter, type Activity } from './room-character';

const WALK_SPEED = 3.4;
const RUN_SPEED = 7.0;
const AUTO_RUN_DISTANCE = 14; // clicks farther than this run instead of walk
const CHAR_RADIUS = 0.35;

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
	// ---- reduced motion: live-updating, same discipline as the rest of the
	// site. Direct manipulation (WASD, orbit, tap-to-travel) stays available;
	// what changes is that travel teleports instead of animating, and all
	// ambient/limb animation goes still. ----
	const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
	let prefersReduced = motionQuery.matches;

	let renderer: THREE.WebGLRenderer;
	try {
		renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
	} catch {
		return;
	}
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFShadowMap;
	host.appendChild(renderer.domElement);
	host.tabIndex = 0; // WASD only applies while the world is focused
	host.classList.add('is-active');

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 150);

	const controls = new OrbitControls(camera, renderer.domElement);
	controls.enableDamping = !prefersReduced;
	controls.dampingFactor = 0.08;
	controls.enablePan = false;
	controls.minDistance = 3.5;
	controls.maxDistance = 24;
	controls.minPolarAngle = Math.PI * 0.12;
	controls.maxPolarAngle = Math.PI * 0.49;

	scene.add(new THREE.AmbientLight(0xffffff, 0.62));
	const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
	keyLight.position.set(14, 22, 12);
	keyLight.castShadow = true;
	keyLight.shadow.mapSize.set(2048, 2048);
	keyLight.shadow.camera.left = -34;
	keyLight.shadow.camera.right = 34;
	keyLight.shadow.camera.top = 24;
	keyLight.shadow.camera.bottom = -24;
	keyLight.shadow.camera.far = 70;
	keyLight.shadow.bias = -0.0018;
	scene.add(keyLight);

	// ---- world & character ----
	const kit = createThemeKit();
	const projectIds = Array.from(details)
		.map((d) => d.dataset.stationId)
		.filter((id): id is string => Boolean(id) && id!.startsWith('project-'));
	const world = buildWorld(kit, projectIds);
	scene.add(world.group);

	const character = buildCharacter(kit);
	const char = character.group;
	scene.add(char);

	const stationActivity: Record<string, Activity> = {};
	details.forEach((d) => {
		const id = d.dataset.stationId;
		const activity = d.dataset.activity as Activity | undefined;
		if (id && activity) stationActivity[id] = activity;
	});

	// spawn seated at the desk, camera over the shoulder
	const spawn = world.stationTargets.desk ?? { x: -18, z: 0, yaw: Math.PI };
	let currentStationId: string | null = world.stationTargets.desk ? 'desk' : null;
	char.position.set(spawn.x, spawn.standY ?? 0, spawn.z);
	character.setHeading(spawn.yaw, true);
	character.setActivity(currentStationId ? (stationActivity[currentStationId] ?? 'idle') : 'idle');
	controls.target.set(spawn.x, (spawn.standY ?? 0) + 1.25, spawn.z);
	camera.position.set(spawn.x, 6.4, spawn.z + 10.5);
	controls.update();

	// ==================== navigation ====================
	let waypoints: Array<{ x: number; z: number }> = [];
	let navStationId: string | null = null;
	let pendingInspect = false;
	let navRun = false;
	let stuckTime = 0;

	function roomIndex(x: number): number {
		return x < world.doorwayXs[0] ? 0 : x > world.doorwayXs[1] ? 2 : 1;
	}

	const ROOM_ID_BY_INDEX = ['tech', 'mechanical', 'community'] as const;

	// A single leg (from -> to) within one room, made safe against that
	// room's furniture and walls. Direct line if it's clear; otherwise try
	// stair-step detours (exit along one point's column to a crossing
	// height, cross, descend along the other's column) at each of several
	// candidate heights -- the room's open center, but also each endpoint's
	// own z and z=0 (every doorway gap's height; the room center can itself
	// sit outside a gap and clip the wall panel flanking it, which is
	// exactly what stranded trips through the community-room doorway
	// before this was widened past a single fixed height). First route
	// that comes back fully clear wins; the plain room-center as a lone
	// waypoint is the last resort. Exhaustively verified offline (every
	// station to every other station, 380 pairs, against the complete
	// collider list including walls) that this always finds a clear route.
	function safeLeg(
		from: { x: number; z: number },
		to: { x: number; z: number },
		roomIdx: number
	): Array<{ x: number; z: number }> {
		if (!segmentBlocked(from.x, from.z, to.x, to.z)) return [to];
		const roomCenter = world.roomCenters[ROOM_ID_BY_INDEX[roomIdx]];
		const heights = [...new Set([roomCenter.z, from.z, to.z, 0])];
		const candidates: Array<Array<{ x: number; z: number }>> = [];
		for (const z of heights) {
			candidates.push([{ x: to.x, z: from.z }, { x: to.x, z }, to]);
			candidates.push([{ x: from.x, z }, { x: to.x, z }, to]);
			candidates.push([{ x: to.x, z: from.z }, to]);
			candidates.push([{ x: from.x, z }, to]);
			candidates.push([{ x: to.x, z }, to]);
		}
		candidates.push([roomCenter, to]);
		for (const route of candidates) {
			let prev = from;
			let clear = true;
			for (const wp of route) {
				if (segmentBlocked(prev.x, prev.z, wp.x, wp.z)) {
					clear = false;
					break;
				}
				prev = wp;
			}
			if (clear) return route;
		}
		return [roomCenter, to]; // stuck-timeout + recovery-to-center is the backstop
	}

	// Rooms sit in a row, so cross-room pathing is just "thread the doorways
	// in order", with every hop (start -> doorway, doorway -> doorway,
	// doorway -> target) passed through safeLeg so furniture near either
	// end of any hop -- not just the final approach -- gets routed around.
	function routeTo(tx: number, tz: number): Array<{ x: number; z: number }> {
		const points: Array<{ x: number; z: number }> = [];
		let cursor = { x: char.position.x, z: char.position.z };
		const from = roomIndex(char.position.x);
		const to = roomIndex(tx);
		if (from < to) {
			for (let d = from; d < to; d++) {
				const doorway = { x: world.doorwayXs[d], z: 0 };
				points.push(...safeLeg(cursor, doorway, from));
				cursor = doorway;
			}
		} else if (from > to) {
			for (let d = from - 1; d >= to; d--) {
				const doorway = { x: world.doorwayXs[d], z: 0 };
				points.push(...safeLeg(cursor, doorway, from));
				cursor = doorway;
			}
		}
		points.push(...safeLeg(cursor, { x: tx, z: tz }, to));
		return points;
	}

	function beginNav(
		tx: number,
		tz: number,
		opts: { run?: boolean; stationId?: string | null; inspect?: boolean } = {}
	) {
		closeInspect();
		currentStationId = null;
		navStationId = opts.stationId ?? null;
		pendingInspect = Boolean(opts.inspect);
		character.setActivity('idle');
		stuckTime = 0;
		if (prefersReduced) {
			waypoints = [];
			navRun = false;
			char.position.x = tx;
			char.position.z = tz;
			arrive(tx, tz);
			return;
		}
		const route = routeTo(tx, tz);
		// Run/walk is decided off the actual planned route length, not the
		// straight-line distance to the target -- a furniture detour can make
		// a "close" target's real walk several times longer than as-the-crow-
		// flies, and that mismatch left walking trips taking 15-20s.
		let routeLength = 0;
		let cursor = { x: char.position.x, z: char.position.z };
		for (const wp of route) {
			routeLength += Math.hypot(wp.x - cursor.x, wp.z - cursor.z);
			cursor = wp;
		}
		navRun = Boolean(opts.run) || routeLength > AUTO_RUN_DISTANCE;
		waypoints = route;
	}

	function arrive(x: number, z: number) {
		waypoints = [];
		if (navStationId) {
			const target = world.stationTargets[navStationId];
			char.position.x = target.x;
			char.position.z = target.z;
			character.setHeading(target.yaw, prefersReduced);
			currentStationId = navStationId;
			character.setActivity(stationActivity[navStationId] ?? 'idle');
			const id = navStationId;
			navStationId = null;
			if (pendingInspect) openInspect(id);
		} else {
			char.position.x = x;
			char.position.z = z;
		}
		pendingInspect = false;
	}

	// ---- collision: slide along axis-aligned wall/furniture boxes ----
	function blocked(px: number, pz: number): boolean {
		for (const c of world.colliders) {
			if (
				px > c.minX - CHAR_RADIUS &&
				px < c.maxX + CHAR_RADIUS &&
				pz > c.minZ - CHAR_RADIUS &&
				pz < c.maxZ + CHAR_RADIUS
			) {
				return true;
			}
		}
		return false;
	}

	function collide(x: number, z: number, nx: number, nz: number): [number, number] {
		if (!blocked(nx, nz)) return [nx, nz];
		if (!blocked(nx, z)) return [nx, z];
		if (!blocked(x, nz)) return [x, nz];
		return [x, z];
	}

	// Straight-line (not point) collision test: a route's final approach can
	// clip straight through a collider that neither its start nor end point
	// touches (e.g. the desk cluster corner between the mechanical doorway
	// and the CAD computer). Standard slab method against every collider.
	function segmentBlocked(x1: number, z1: number, x2: number, z2: number): boolean {
		const dx = x2 - x1;
		const dz = z2 - z1;
		for (const c of world.colliders) {
			let tmin = 0;
			let tmax = 1;
			let hit = true;
			const axes: Array<[number, number, number, number]> = [
				[x1, dx, c.minX - CHAR_RADIUS, c.maxX + CHAR_RADIUS],
				[z1, dz, c.minZ - CHAR_RADIUS, c.maxZ + CHAR_RADIUS],
			];
			for (const [origin, d, lo, hi] of axes) {
				if (Math.abs(d) < 1e-9) {
					if (origin < lo || origin > hi) {
						hit = false;
						break;
					}
					continue;
				}
				let t0 = (lo - origin) / d;
				let t1 = (hi - origin) / d;
				if (t0 > t1) [t0, t1] = [t1, t0];
				tmin = Math.max(tmin, t0);
				tmax = Math.min(tmax, t1);
				if (tmin > tmax) {
					hit = false;
					break;
				}
			}
			if (hit) return true;
		}
		return false;
	}

	// ==================== keyboard ====================
	const KEYMAP: Record<string, string> = {
		w: 'w', a: 'a', s: 's', d: 'd', shift: 'shift',
		arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd',
	};
	const keys = new Set<string>();
	host.addEventListener('keydown', (event) => {
		if (event.key === 'Escape') {
			closeInspect();
			return;
		}
		const key = KEYMAP[event.key.toLowerCase()];
		if (!key) return;
		keys.add(key);
		if (key !== 'shift') event.preventDefault(); // arrows must not scroll the page
	});
	host.addEventListener('keyup', (event) => {
		const key = KEYMAP[event.key.toLowerCase()];
		if (key) keys.delete(key);
	});
	host.addEventListener('blur', () => keys.clear());

	// ==================== per-frame movement ====================
	const TMP_FWD = new THREE.Vector3();

	function updateMovement(dt: number): { moving: boolean; running: boolean } {
		let vx = 0;
		let vz = 0;
		let moving = false;
		let running = false;

		const inX = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
		const inZ = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0);

		if (inX || inZ) {
			// direct drive cancels any click-travel in progress
			if (waypoints.length || navStationId) {
				waypoints = [];
				navStationId = null;
				pendingInspect = false;
			}
			if (currentStationId) {
				currentStationId = null;
				character.setActivity('idle');
				closeInspect();
			}
			camera.getWorldDirection(TMP_FWD);
			TMP_FWD.y = 0;
			TMP_FWD.normalize();
			vx = TMP_FWD.x * inZ + -TMP_FWD.z * inX;
			vz = TMP_FWD.z * inZ + TMP_FWD.x * inX;
			const len = Math.hypot(vx, vz) || 1;
			running = keys.has('shift');
			const speed = running ? RUN_SPEED : WALK_SPEED;
			vx = (vx / len) * speed;
			vz = (vz / len) * speed;
			moving = true;
		} else if (waypoints.length) {
			const wp = waypoints[0];
			const dx = wp.x - char.position.x;
			const dz = wp.z - char.position.z;
			const dist = Math.hypot(dx, dz);
			running = navRun;
			const speed = running ? RUN_SPEED : WALK_SPEED;
			// A frame's step must never overshoot the waypoint: at low fps the
			// step (speed * dt) can exceed a fixed arrival radius and the
			// character would ping-pong across the point forever. Reached-or-
			// would-overshoot snaps onto it instead (collision-checked, and a
			// step is always shorter than any collider is thick, so the snap
			// can't pass through anything).
			if (dist <= Math.max(0.2, speed * dt)) {
				const [sx, sz] = collide(char.position.x, char.position.z, wp.x, wp.z);
				if (sx === wp.x && sz === wp.z) {
					char.position.x = wp.x;
					char.position.z = wp.z;
					waypoints.shift();
					if (!waypoints.length) {
						arrive(wp.x, wp.z);
						return { moving: false, running: false };
					}
					return { moving: true, running };
				}
				// waypoint itself is unreachable (flush against furniture):
				// end the trip here, still counting as arrival when close
				const wasStation = navStationId;
				waypoints = [];
				if (wasStation && dist < 2.2) {
					arrive(wp.x, wp.z);
				} else {
					navStationId = null;
					pendingInspect = false;
				}
				return { moving: false, running: false };
			}
			vx = (dx / dist) * speed;
			vz = (dz / dist) * speed;
			moving = true;
		}

		if (moving) {
			const [nx, nz] = collide(
				char.position.x,
				char.position.z,
				char.position.x + vx * dt,
				char.position.z + vz * dt
			);
			const stepped = Math.hypot(nx - char.position.x, nz - char.position.z);
			char.position.x = nx;
			char.position.z = nz;
			character.setHeading(Math.atan2(vx, vz));

			// travel that stops making progress (cornered on furniture) ends;
			// close enough to a station still counts as arriving. A genuinely
			// abandoned trip (not near enough to arrive) resets to the current
			// room's open center rather than leaving the character wedged
			// against whatever it clipped -- otherwise that bad position
			// becomes the *next* trip's start point and failures compound.
			if (waypoints.length) {
				if (stepped < 0.004) {
					stuckTime += dt;
					if (stuckTime > 0.6) {
						const last = waypoints[waypoints.length - 1];
						const near = Math.hypot(last.x - char.position.x, last.z - char.position.z) < 2.2;
						waypoints = [];
						if (navStationId && near) {
							arrive(last.x, last.z);
						} else {
							navStationId = null;
							pendingInspect = false;
							const recovery = world.roomCenters[ROOM_ID_BY_INDEX[roomIndex(char.position.x)]];
							char.position.x = recovery.x;
							char.position.z = recovery.z;
						}
						return { moving: false, running: false };
					}
				} else {
					stuckTime = 0;
				}
			}
		}

		// vertical: chair seats override, the stage platform steps up
		const seatY = currentStationId ? world.stationTargets[currentStationId]?.standY : undefined;
		const targetY = seatY ?? world.floorHeightAt(char.position.x, char.position.z);
		char.position.y += (targetY - char.position.y) * Math.min(1, dt * 12);

		return { moving, running };
	}

	// ==================== follow camera ====================
	const TMP_FOLLOW = new THREE.Vector3();

	function updateCamera(dt: number) {
		TMP_FOLLOW.set(char.position.x, char.position.y + 1.25, char.position.z)
			.sub(controls.target)
			.multiplyScalar(prefersReduced ? 1 : Math.min(1, dt * 7));
		camera.position.add(TMP_FOLLOW);
		controls.target.add(TMP_FOLLOW);
		controls.update();
	}

	// ==================== pointer: orbit vs travel vs inspect ====================
	const raycaster = new THREE.Raycaster();
	const pointer = new THREE.Vector2();
	const walkableSet = new Set<THREE.Object3D>(world.walkables);
	const wallSet = new Set<THREE.Object3D>(world.wallMeshes);
	let dragDistance = 0;

	function raycastHits(event: PointerEvent | MouseEvent) {
		const rect = renderer.domElement.getBoundingClientRect();
		pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
		pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
		raycaster.setFromCamera(pointer, camera);
		return raycaster.intersectObjects(world.group.children, true);
	}

	function wallIsSolid(object: THREE.Object3D): boolean {
		return (
			wallSet.has(object) &&
			((object as THREE.Mesh).material as THREE.MeshLambertMaterial).opacity > 0.5
		);
	}

	let hoveredId: string | null = null;
	function setHover(id: string | null) {
		if (id === hoveredId) return;
		if (hoveredId && world.stationObjects[hoveredId]) {
			gsap.to(world.stationObjects[hoveredId].scale, { x: 1, y: 1, z: 1, duration: 0.25 });
		}
		hoveredId = id;
		if (id && world.stationObjects[id] && !prefersReduced) {
			gsap.to(world.stationObjects[id].scale, { x: 1.06, y: 1.06, z: 1.06, duration: 0.25 });
		}
		renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
	}

	renderer.domElement.addEventListener('pointerdown', () => {
		dragDistance = 0;
		renderer.domElement.classList.add('is-dragging');
		host.focus({ preventScroll: true });
	});
	window.addEventListener('pointerup', () =>
		renderer.domElement.classList.remove('is-dragging')
	);
	renderer.domElement.addEventListener('pointermove', (event) => {
		dragDistance += Math.abs(event.movementX) + Math.abs(event.movementY);
		let found: string | null = null;
		for (const hit of raycastHits(event)) {
			const id = world.resolveStationId(hit.object);
			if (id) {
				found = id;
				break;
			}
			if (walkableSet.has(hit.object) || wallIsSolid(hit.object)) break;
		}
		setHover(found);
	});
	renderer.domElement.addEventListener('pointerleave', () => setHover(null));

	renderer.domElement.addEventListener('click', (event) => {
		if (dragDistance > 6) return; // that was an orbit drag
		for (const hit of raycastHits(event)) {
			const id = world.resolveStationId(hit.object);
			if (id) {
				const target = world.stationTargets[id];
				beginNav(target.x, target.z, { stationId: id, inspect: true, run: event.shiftKey });
				return;
			}
			if (wallIsSolid(hit.object)) return;
			if (walkableSet.has(hit.object)) {
				const x = THREE.MathUtils.clamp(hit.point.x, world.bounds.minX, world.bounds.maxX);
				const z = THREE.MathUtils.clamp(hit.point.z, world.bounds.minZ, world.bounds.maxZ);
				beginNav(x, z, { run: event.shiftKey });
				return;
			}
			// decor: fall through to whatever is behind it (usually the floor)
		}
	});

	// double-click upgrades the current trip to a run
	renderer.domElement.addEventListener('dblclick', () => {
		if (dragDistance > 6) return;
		navRun = true;
	});

	// ==================== inspect panel ====================
	function openInspect(stationId: string) {
		const sourceDetails = document.querySelector<HTMLDetailsElement>(
			`[data-station-id="${stationId}"]`
		);
		const sourcePanel = sourceDetails?.querySelector('.room-panel');
		if (!sourceDetails || !sourcePanel) return;
		sourceDetails.open = true; // keeps the accessible baseline in sync
		ui.body.innerHTML = sourcePanel.innerHTML;
		ui.panel.hidden = false;
		ui.panel.setAttribute('aria-hidden', 'false');
		ui.panel.classList.add('is-open');
		gsap.killTweensOf(ui.panel);
		gsap.fromTo(
			ui.panel,
			{ opacity: 0, y: -8, scale: 0.97 },
			{
				opacity: 1,
				y: 0,
				scale: 1,
				duration: prefersReduced ? 0.001 : 0.35,
				ease: 'back.out(1.6)',
			}
		);
	}

	function closeInspect() {
		if (ui.panel.hidden) return;
		gsap.killTweensOf(ui.panel);
		gsap.to(ui.panel, {
			opacity: 0,
			y: -8,
			scale: 0.97,
			duration: prefersReduced ? 0.001 : 0.22,
			ease: 'power1.in',
			onComplete: () => {
				ui.panel.hidden = true;
				ui.panel.setAttribute('aria-hidden', 'true');
				ui.panel.classList.remove('is-open');
			},
		});
	}
	ui.closeBtn.addEventListener('click', closeInspect);

	// accessible path: opening a station's <details> walks the character there
	details.forEach((stationEl) => {
		stationEl.addEventListener('toggle', () => {
			if (!stationEl.open) return;
			const id = stationEl.dataset.stationId;
			if (!id || id === currentStationId || id === navStationId) return;
			const target = world.stationTargets[id];
			if (target) beginNav(target.x, target.z, { stationId: id });
		});
	});

	// room nav buttons: run to that room (the camera follows)
	ui.navButtons.forEach((btn) => {
		btn.addEventListener('click', () => {
			const center = world.roomCenters[btn.dataset.roomNav ?? ''];
			if (center) beginNav(center.x, center.z, { run: true });
		});
	});

	// ==================== wall fade (camera line-of-sight) ====================
	const fadeRaycaster = new THREE.Raycaster();
	const TMP_EYE = new THREE.Vector3();
	const TMP_DIR = new THREE.Vector3();

	function updateWallFade(dt: number) {
		TMP_EYE.set(char.position.x, char.position.y + 1.1, char.position.z);
		TMP_DIR.copy(TMP_EYE).sub(camera.position);
		const dist = TMP_DIR.length();
		fadeRaycaster.set(camera.position, TMP_DIR.normalize());
		fadeRaycaster.far = dist;
		const hits = fadeRaycaster.intersectObjects(world.wallMeshes, false);
		const fading = new Set(hits.map((h) => h.object));
		const k = prefersReduced ? 1 : Math.min(1, dt * 10);
		world.wallMeshes.forEach((mesh) => {
			const material = mesh.material as THREE.MeshLambertMaterial;
			const target = fading.has(mesh) ? 0.15 : 1;
			material.opacity += (target - material.opacity) * k;
		});
	}

	// ==================== floating room labels ====================
	const TMP_LABEL = new THREE.Vector3();
	const labels: Array<{ el: HTMLDivElement; pos: THREE.Vector3 }> = [];
	ui.navButtons.forEach((btn) => {
		const id = btn.dataset.roomNav ?? '';
		const center = world.roomCenters[id];
		if (!center) return;
		const el = document.createElement('div');
		el.className = 'room-scene-label';
		el.textContent = btn.textContent?.trim() ?? '';
		host.appendChild(el);
		labels.push({ el, pos: new THREE.Vector3(center.x, 5.4, -3) });
	});

	function updateLabels() {
		labels.forEach(({ el, pos }) => {
			TMP_LABEL.copy(pos).project(camera);
			if (TMP_LABEL.z > 1 || Math.abs(TMP_LABEL.x) > 1.05 || Math.abs(TMP_LABEL.y) > 1.05) {
				el.style.opacity = '0';
				return;
			}
			el.style.opacity = '1';
			el.style.transform = `translate(${(TMP_LABEL.x * 0.5 + 0.5) * host.clientWidth}px, ${
				(-TMP_LABEL.y * 0.5 + 0.5) * host.clientHeight
			}px)`;
		});
	}

	// ==================== reduced motion & theme ====================
	motionQuery.addEventListener('change', (event) => {
		prefersReduced = event.matches;
		controls.enableDamping = !prefersReduced;
		if (prefersReduced && waypoints.length) {
			const last = waypoints[waypoints.length - 1];
			char.position.x = last.x;
			char.position.z = last.z;
			arrive(last.x, last.z);
		}
	});

	new MutationObserver(() => kit.applyTheme()).observe(document.documentElement, {
		attributes: true,
		attributeFilter: ['data-theme'],
	});
	window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () =>
		kit.applyTheme()
	);

	// ==================== sizing & render loop ====================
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

	let rafId = 0;
	let last = performance.now();

	function frame(now: number) {
		rafId = requestAnimationFrame(frame);
		// dt is clamped high enough that movement keeps wall-clock speed down
		// to ~10fps devices, but low enough that one step (RUN_SPEED * 0.1 =
		// 0.7) can never tunnel through a wall's collider (1.0 thick with the
		// character radius folded in).
		const dt = Math.min((now - last) / 1000, 0.1);
		last = now;
		const t = now / 1000;
		const mv = updateMovement(dt);
		updateCamera(dt);
		character.update(dt, t, { moving: mv.moving, running: mv.running, reduced: prefersReduced });
		if (!prefersReduced) world.updateAmbient(t);
		updateWallFade(dt);
		updateLabels();
		renderer.render(scene, camera);
	}

	// pause the loop entirely while scrolled off-screen
	const viewObserver = new IntersectionObserver(
		(entries) => {
			entries.forEach((entry) => {
				if (entry.isIntersecting && !rafId) {
					last = performance.now();
					rafId = requestAnimationFrame(frame);
				}
				if (!entry.isIntersecting && rafId) {
					cancelAnimationFrame(rafId);
					rafId = 0;
				}
			});
		},
		{ threshold: 0.05 }
	);
	viewObserver.observe(host);

	// dev-only handle so end-to-end checks can drive and assert the scene
	if (import.meta.env.DEV) {
		(window as unknown as Record<string, unknown>).__roomDebug = {
			pos: () => [char.position.x, char.position.y, char.position.z],
			nav: (id: string) => {
				const target = world.stationTargets[id];
				if (target) beginNav(target.x, target.z, { stationId: id, inspect: true });
			},
			inspectOpen: () => !ui.panel.hidden,
			stations: () => Object.keys(world.stationTargets),
			route: (id: string) => {
				const target = world.stationTargets[id];
				if (!target) return null;
				return routeTo(target.x, target.z);
			},
			waypoints: () => waypoints,
		};
	}
}
