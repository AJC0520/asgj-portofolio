// The town itself (Phaser): builds the map from the config, moves the player and the agents, notices what the player
// is standing next to, and reports to the React menus through the bus. All content comes from ../config/.

import Phaser from 'phaser';
import { AGENTS } from '../config/agents';
import { BORDER_STYLES, GROUND, HOUSE_STYLES, PATH_STYLES, PROPS as PROP_TYPES, SCENERY, SHEETS, type SheetKey } from '../config/assets';
import { BUILDINGS } from '../config/buildings';
import { AGENT_SPEED, BORDER, BUILDING_LABELS, DEBUG, SURROUNDINGS, INTERACT_RADIUS, PATHS, PLAYER, PROPS, WANDER, WORLD } from '../config/world';
import type { Agent, Building, Occupant, Plan, Point, Sprite, Target } from '../types';
import type { Bus } from './bus';
import { createClock } from './clock';
import { destinationName, destinationOf, doorOf, formatTime, planAt, planKey, resolvePlace } from './schedule';

type Walker = {
	agent: Agent;
	sprite: Phaser.GameObjects.Sprite;
	label: Phaser.GameObjects.Text;
	route: Point[]; // points still to walk through; empty when standing still
	plan: Plan; // what it's doing: an errand, work, or free time
	key: string; // planKey(plan), to notice when the plan changes
	inside?: Building; // the building it's in (working), out of sight
	restUntil: number; // free time: when it sets off for the next stroll (scene time, ms)
	step: number; // walking time, for the wobble
};

const WOBBLE = 7; // degrees a character rocks while walking
const FADE_MS = 250; // going in or out of a door

export class AsgardScene extends Phaser.Scene {
	private bus: Bus;
	private clock!: ReturnType<typeof createClock>;
	private clockSign!: Phaser.GameObjects.Text;
	private player!: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
	private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
	private walkers: Walker[] = [];
	private near: Target | null = null;
	private inputEnabled = true;
	private lastClock = '';
	private playerStep = 0;
	private debug?: Phaser.GameObjects.Graphics;
	private pointerInside = false;
	private solid!: Phaser.Tilemaps.TilemapLayer;

	constructor(bus: Bus) {
		super('asgard');
		this.bus = bus;
	}

	preload() {
		this.load.on('progress', (value: number) => this.bus.emit('progress', value));
		this.events.once('create', () => this.bus.emit('ready', true)); // after create() has built the town
		for (const [key, sheet] of Object.entries(SHEETS)) {
			this.load.spritesheet(key, sheet.url, { frameWidth: sheet.frameWidth, frameHeight: sheet.frameHeight });
		}
	}

	create() {
		// The (simulated) day starts now that the town is ready, not while it was loading
		this.clock = createClock();
		const t = WORLD.tileSize;
		this.buildSurroundings();
		const solid = this.buildMap();
		this.solid = solid;
		if (BUILDING_LABELS) this.labelBuildings();

		// The town's clock: a sign just inside the fence's top-right corner, in the same style as the building signs
		this.clockSign = this.addText(WORLD.width - t - 3, t + 3, '', this.signStyle({ x: 4, y: 2 }))
			.setOrigin(1, 0)
			.setDepth(25);

		this.physics.world.setBounds(0, 0, WORLD.width, WORLD.height);

		// The player: a small body at the feet, so it can walk up close to things
		this.player = this.physics.add.sprite(PLAYER.spawn.x, PLAYER.spawn.y, PLAYER.sprite.sheet, PLAYER.sprite.frame);
		this.player.body.setSize(10, 6).setOffset(3, 10);
		this.player.setCollideWorldBounds(true).setDepth(20);
		this.physics.add.collider(this.player, solid);

		// Agents start where their plan has them right now: at an errand, inside at work, or out strolling near home
		const now = this.clock.now();
		for (const agent of AGENTS) {
			const plan = planAt(agent, now);
			const at = plan.kind === 'errand' ? destinationOf(plan.entry) : plan.kind === 'work' ? doorOf(plan.building) : this.strollPoint(agent);
			const sprite = this.add.sprite(at.x, at.y, agent.sprite.sheet, agent.sprite.frame).setDepth(10);
			const label = this.addText(at.x, at.y - t, agent.name, { fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#1b1b1b', strokeThickness: 2 })
				.setOrigin(0.5, 1)
				.setDepth(30);
			const walker: Walker = { agent, sprite, label, route: [], plan, key: planKey(plan), restUntil: 0, step: 0 };
			if (plan.kind === 'work') this.goInside(walker, plan.building, false);
			this.walkers.push(walker);
		}

		// Camera: the whole town fitted to the window, or (with a number zoom) a close-up that follows the player
		const camera = this.cameras.main;
		camera.roundPixels = true;
		if (WORLD.zoom === 'fit') {
			this.fit();
			this.scale.on('resize', () => this.fit());
		} else {
			camera.setBounds(0, 0, WORLD.width, WORLD.height);
			camera.setZoom(WORLD.zoom);
			this.sharpenText();
			camera.startFollow(this.player, true, 0.15, 0.15);
		}

		// Keys: arrows or WASD to walk; E, Space or Enter to interact
		const keyboard = this.input.keyboard!;
		this.keys = keyboard.addKeys({
			up: 'UP',
			down: 'DOWN',
			left: 'LEFT',
			right: 'RIGHT',
			w: 'W',
			a: 'A',
			s: 'S',
			d: 'D',
		}) as AsgardScene['keys'];
		const interact = () => {
			if (this.inputEnabled && this.near) this.bus.emit('interact', this.near);
		};
		keyboard.on('keydown-E', interact);
		keyboard.on('keydown-SPACE', interact);
		keyboard.on('keydown-ENTER', interact);

		if (DEBUG) {
			this.drawGrid();
			this.debug = this.add.graphics().setDepth(40);
			this.input.on('pointermove', () => (this.pointerInside = true));
			this.input.on('gameout', () => {
				this.pointerInside = false;
				this.bus.emit('pointer', null);
			});
		}
	}

	// The look of the town's signs (building names, the clock)
	private signStyle(padding: { x: number; y: number }): Phaser.Types.GameObjects.Text.TextStyle {
		return { fontFamily: 'monospace', fontSize: '8px', color: '#ffe9a8', backgroundColor: '#1b1b1bcc', padding };
	}

	// All text goes through here. It's sized in world pixels, and re-rendered at the camera's zoom (see sharpenText),
	// so each letter is drawn at its real size on screen, smooth, instead of being scaled up blocky.
	private texts: Phaser.GameObjects.Text[] = [];

	private addText(x: number, y: number, content: string, style: Phaser.Types.GameObjects.Text.TextStyle) {
		const text = this.add.text(x, y, content, style);
		this.texts.push(text);
		this.sharpen(text);
		return text;
	}

	private sharpen(text: Phaser.GameObjects.Text) {
		text.setResolution(this.cameras.main.zoom);
		text.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
	}

	private sharpenText() {
		for (const text of this.texts) this.sharpen(text);
	}

	// A small dark sign with the building's name, centred just above its roof
	private labelBuildings() {
		const t = WORLD.tileSize;
		for (const building of BUILDINGS) {
			const width = Math.max(...HOUSE_STYLES[building.style].tiles.map((row) => row.length)) * t;
			this
				.addText(building.x + width / 2, building.y - 2, building.name, this.signStyle({ x: 3, y: 1 }))
				.setOrigin(0.5, 1)
				.setDepth(25);
		}
	}

	// Scale the camera so the whole map fits the window, with a little room around it, and centre it
	// Whole-number zoom (every art pixel exactly N screen pixels) keeps the pixel art crisp and even; it's used unless
	// rounding down would shrink the town by more than a fifth (small windows), where the exact fit is kept instead.
	private fit() {
		const camera = this.cameras.main;
		const fit = Math.min(this.scale.width / WORLD.width, this.scale.height / WORLD.height) * 0.96;
		const whole = Math.floor(fit);
		camera.setZoom(whole >= 1 && whole / fit >= 0.8 ? whole : fit);
		camera.centerOn(WORLD.width / 2, WORLD.height / 2);
		this.drawGrid();
		this.sharpenText();
	}

	// Every sheet becomes a tileset of a map; a tile's index is its sheet's first index plus its frame
	private tilesetsFor(map: Phaser.Tilemaps.Tilemap) {
		const first: Partial<Record<SheetKey, number>> = {};
		const tilesets: Phaser.Tilemaps.Tileset[] = [];
		let next = 0;
		for (const [key, sheet] of Object.entries(SHEETS) as [SheetKey, (typeof SHEETS)[SheetKey]][]) {
			const image = this.textures.get(key).getSourceImage() as HTMLImageElement;
			tilesets.push(map.addTilesetImage(key, key, sheet.frameWidth, sheet.frameHeight, 0, 0, next)!);
			first[key] = next;
			next += (image.width / sheet.frameWidth) * (image.height / sheet.frameHeight);
		}
		return { tilesets, index: (sprite: Sprite) => first[sprite.sheet]! + sprite.frame };
	}

	// The land outside the fence: a wide ring around the town (deep enough to fill any screen), with a forest, hills,
	// a lake or a meadow on each side (SURROUNDINGS). Drawn underneath the town; nobody can walk out there.
	private buildSurroundings() {
		const t = WORLD.tileSize;
		const cols = Math.ceil(WORLD.width / t);
		const rows = Math.ceil(WORLD.height / t);
		const ring = 40; // tiles beyond the town on every side
		const map = this.make.tilemap({ tileWidth: t, tileHeight: t, width: cols + ring * 2, height: rows + ring * 2 });
		const { tilesets, index } = this.tilesetsFor(map);
		const at = { x: -ring * t, y: -ring * t };
		const ground = map.createBlankLayer('out-ground', tilesets, at.x, at.y)!.setDepth(-3);
		const water = map.createBlankLayer('out-water', tilesets, at.x, at.y)!.setDepth(-2);
		const decor = map.createBlankLayer('out-decor', tilesets, at.x, at.y)!.setDepth(-1);

		// c, r: tile position relative to the town (0, 0 = its top-left tile). What's out there, and how far from the fence.
		const landscapeAt = (c: number, r: number) => {
			if (c < 0) return { kind: SURROUNDINGS.west, depth: -c };
			if (c >= cols) return { kind: SURROUNDINGS.east, depth: c - cols + 1 };
			if (r < 0) return { kind: SURROUNDINGS.north, depth: -r };
			if (r >= rows) return { kind: SURROUNDINGS.south, depth: r - rows + 1 };
			return null; // the town itself
		};
		const gap = 0; // tiles of open grass just outside the fence (0: the land starts right at it)
		const isWater = (c: number, r: number) => {
			const land = landscapeAt(c, r);
			return !!land && land.kind === 'water' && land.depth > gap;
		};
		const chance = (c: number, r: number, salt: number) => this.hash(c * 7 + salt, r * 13 - salt) / 0xffffffff;

		for (let r = -ring; r < rows + ring; r++) {
			for (let c = -ring; c < cols + ring; c++) {
				const tc = c + ring;
				const tr = r + ring;
				ground.putTileAt(index({ sheet: GROUND.sheet, frame: this.pickAt(GROUND.frames, c, r) }), tc, tr);
				const land = landscapeAt(c, r);
				if (!land || land.depth <= gap) continue;

				if (isWater(c, r)) {
					// Shore tiles where the water meets land
					const w = SCENERY.water;
					const n = !isWater(c, r - 1);
					const s = !isWater(c, r + 1);
					const west = !isWater(c - 1, r);
					const east = !isWater(c + 1, r);
					const frame =
						n && west ? w.topLeft : n && east ? w.topRight : s && west ? w.bottomLeft : s && east ? w.bottomRight : n ? w.top : s ? w.bottom : west ? w.left : east ? w.right : w.center;
					water.putTileAt(index({ sheet: w.sheet, frame }), tc, tr);
					continue;
				}

				// Thick from the first row (often all you see on a normal screen), and thicker further out
				const deep = Math.min(1, (land.depth - gap - 1) / 3);
				const roll = chance(c, r, 1);
				if (land.kind === 'forest' && roll < 0.6 + 0.3 * deep) decor.putTileAt(index(this.pickAt(SCENERY.trees, c, r)), tc, tr);
				else if (land.kind === 'hills' && roll < 0.35 + 0.2 * deep) decor.putTileAt(index(this.pickAt(SCENERY.hills, c, r)), tc, tr);
				else if (land.kind === 'hills' && roll > 0.85) decor.putTileAt(index(this.pickAt(SCENERY.trees, c, r)), tc, tr);
				else if (land.kind === 'meadow' && roll < 0.06) decor.putTileAt(index(this.pickAt(SCENERY.trees, c, r)), tc, tr);
				else if (land.kind === 'meadow' && roll > 0.9) decor.putTileAt(index(this.pickAt(SCENERY.flowers, c, r)), tc, tr);
			}
		}
	}

	// A fixed scatter (the same every time): a hash of a tile's position, so no pattern shows
	private hash(c: number, r: number) {
		let h = Math.imul(c, 374761393) + Math.imul(r, 668265263);
		h = Math.imul(h ^ (h >>> 13), 1274126177);
		return (h ^ (h >>> 16)) >>> 0;
	}

	private pickAt<T>(list: T[], c: number, r: number) {
		return list[this.hash(c, r) % list.length];
	}

	// Ground, paths, houses and props as tile layers. Returns the layer the player collides with.
	private buildMap() {
		const t = WORLD.tileSize;
		const cols = Math.ceil(WORLD.width / t);
		const rows = Math.ceil(WORLD.height / t);
		const map = this.make.tilemap({ tileWidth: t, tileHeight: t, width: cols, height: rows });
		const { tilesets, index } = this.tilesetsFor(map);

		const ground = map.createBlankLayer('ground', tilesets)!;
		const paths = map.createBlankLayer('paths', tilesets)!;
		const decor = map.createBlankLayer('decor', tilesets)!;
		const solid = map.createBlankLayer('solid', tilesets)!;

		const pick = <T>(list: T[], c: number, r: number) => this.pickAt(list, c, r);

		for (let r = 0; r < rows; r++) {
			for (let c = 0; c < cols; c++) ground.putTileAt(index({ sheet: GROUND.sheet, frame: pick(GROUND.frames, c, r) }), c, r);
		}

		for (const area of PATHS) {
			const style = PATH_STYLES[area.style ?? 'dirt'];
			const c0 = Math.floor(area.x / t);
			const r0 = Math.floor(area.y / t);
			const c1 = Math.ceil((area.x + area.width) / t);
			const r1 = Math.ceil((area.y + area.height) / t);
			for (let r = Math.max(0, r0); r < Math.min(rows, r1); r++) {
				for (let c = Math.max(0, c0); c < Math.min(cols, c1); c++) paths.putTileAt(index({ sheet: style.sheet, frame: pick(style.frames, c, r) }), c, r);
			}
		}

		for (const building of BUILDINGS) {
			const style = HOUSE_STYLES[building.style];
			const c0 = Math.round(building.x / t);
			const r0 = Math.round(building.y / t);
			style.tiles.forEach((row, r) =>
				row.forEach((frame, c) => {
					if (frame >= 0) solid.putTileAt(index({ sheet: style.sheet as SheetKey, frame }), c0 + c, r0 + r); // -1: empty
				}),
			);
		}

		for (const prop of PROPS) {
			const type = PROP_TYPES[prop.type];
			(type.solid ? solid : decor).putTileAt(index(type), Math.round(prop.x / t), Math.round(prop.y / t));
		}

		// The fence around the edge
		if (BORDER !== 'none') {
			const b = BORDER_STYLES[BORDER];
			const at = (frame: number, c: number, r: number) => solid.putTileAt(index({ sheet: b.sheet, frame }), c, r);
			for (let c = 1; c < cols - 1; c++) {
				at(b.top, c, 0);
				at(b.bottom, c, rows - 1);
			}
			for (let r = 1; r < rows - 1; r++) {
				at(b.left, 0, r);
				at(b.right, cols - 1, r);
			}
			at(b.topLeft, 0, 0);
			at(b.topRight, cols - 1, 0);
			at(b.bottomLeft, 0, rows - 1);
			at(b.bottomRight, cols - 1, rows - 1);
		}

		solid.setCollisionByExclusion([-1]);
		return solid;
	}

	private grid?: Phaser.GameObjects.Graphics;

	// The debug grid, one screen pixel wide at the current zoom
	private drawGrid() {
		if (!DEBUG) return;
		const t = WORLD.tileSize;
		this.grid ??= this.add.graphics().setDepth(5);
		const grid = this.grid.clear();
		grid.lineStyle(1 / this.cameras.main.zoom, 0x000000, 0.12);
		for (let x = 0; x <= WORLD.width; x += t) grid.lineBetween(x, 0, x, WORLD.height);
		for (let y = 0; y <= WORLD.height; y += t) grid.lineBetween(0, y, WORLD.width, y);
	}

	update(_time: number, delta: number) {
		const dt = Math.min(delta, 50) / 1000;
		this.movePlayer(dt);
		this.runPlans();
		this.moveAgents(dt);
		this.findNear();
		if (this.debug) this.drawDebug();
	}

	private movePlayer(dt: number) {
		const k = this.keys;
		let vx = 0;
		let vy = 0;
		if (this.inputEnabled) {
			vx = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
			vy = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
		}
		const length = Math.hypot(vx, vy) || 1;
		this.player.setVelocity((vx / length) * PLAYER.speed, (vy / length) * PLAYER.speed);
		if (vx) this.player.setFlipX(vx < 0);
		this.playerStep = vx || vy ? this.playerStep + dt : 0;
		this.player.setAngle(Math.sin(this.playerStep * 14) * WOBBLE * (vx || vy ? 1 : 0));
	}

	// Each agent's plan for this moment; when it changes, set off for the new one
	private runPlans() {
		const now = this.clock.now();
		const clock = formatTime(now);
		if (clock !== this.lastClock) {
			this.lastClock = clock;
			this.clockSign.setText(clock);
		}
		for (const walker of this.walkers) {
			const plan = planAt(walker.agent, now);
			const key = planKey(plan);
			if (key === walker.key) continue;
			walker.plan = plan;
			walker.key = key;
			// Leaving work (or anything else) means coming out of the building first
			if (walker.inside && !(plan.kind === 'work' && plan.building === walker.inside)) this.comeOut(walker);
			if (plan.kind === 'errand') walker.route = [...(plan.entry.via ?? []), destinationOf(plan.entry)];
			else if (plan.kind === 'work') walker.route = walker.inside ? [] : [doorOf(plan.building)];
			else {
				walker.route = [];
				walker.restUntil = this.time.now + Phaser.Math.Between(300, 1500);
			}
		}
	}

	// A random spot to stroll to: near home, on open ground (not on a house, a tree or the fence)
	private strollPoint(agent: Agent): Point {
		const home = resolvePlace(agent.wander?.around ?? agent.spawn);
		const radius = agent.wander?.radius ?? WANDER.radius;
		const t = WORLD.tileSize;
		for (let tries = 0; tries < 20; tries++) {
			const angle = Math.random() * Math.PI * 2;
			const distance = Math.sqrt(Math.random()) * radius;
			const x = Phaser.Math.Clamp(home.x + Math.cos(angle) * distance, t * 1.5, WORLD.width - t * 1.5);
			const y = Phaser.Math.Clamp(home.y + Math.sin(angle) * distance, t * 1.5, WORLD.height - t * 1.5);
			if (!this.solid.getTileAtWorldXY(x, y)) return { x: Math.round(x), y: Math.round(y) };
		}
		return home;
	}

	// Into a building: fades out at the door, and from then on it's out of sight (and shows up in the building's menu)
	private goInside(walker: Walker, building: Building, animate = true) {
		walker.inside = building;
		walker.route = [];
		const door = doorOf(building);
		walker.sprite.setPosition(door.x, door.y);
		const hide = () => {
			walker.sprite.setVisible(false);
			walker.label.setVisible(false);
		};
		if (!animate) return hide();
		this.tweens.add({ targets: [walker.sprite, walker.label], alpha: 0, duration: FADE_MS, onComplete: hide });
	}

	// Out of the building: appears at its door
	private comeOut(walker: Walker) {
		const door = doorOf(walker.inside!);
		walker.inside = undefined;
		walker.sprite.setPosition(door.x, door.y).setVisible(true).setAlpha(0);
		walker.label.setVisible(true).setAlpha(0);
		this.tweens.add({ targets: [walker.sprite, walker.label], alpha: 1, duration: FADE_MS });
	}

	private moveAgents(dt: number) {
		for (const walker of this.walkers) {
			const { sprite, label, route } = walker;
			const speed = walker.agent.speed ?? AGENT_SPEED;
			let budget = speed * dt;
			while (route.length && budget > 0) {
				const to = route[0];
				const dx = to.x - sprite.x;
				const dy = to.y - sprite.y;
				const distance = Math.hypot(dx, dy);
				if (distance <= budget) {
					sprite.setPosition(to.x, to.y);
					route.shift();
					budget -= distance;
				} else {
					sprite.setPosition(sprite.x + (dx / distance) * budget, sprite.y + (dy / distance) * budget);
					if (dx) sprite.setFlipX(dx < 0);
					budget = 0;
				}
			}
			const walking = route.length > 0;
			walker.step = walking ? walker.step + dt : 0;
			sprite.setAngle(walking ? Math.sin(walker.step * 12) * WOBBLE : 0);
			label.setPosition(sprite.x, sprite.y - WORLD.tileSize / 2 - 1);
			if (walking || walker.inside) continue;

			// Standing still: at work's door, go in; in free time, rest a moment, then stroll somewhere new
			if (walker.plan.kind === 'work') this.goInside(walker, walker.plan.building);
			else if (walker.plan.kind === 'free' && this.time.now >= walker.restUntil) {
				walker.route = [this.strollPoint(walker.agent)];
				const [min, max] = WANDER.pause;
				// The rest starts once it arrives: the walk takes roughly distance / speed
				const to = walker.route[0];
				const walkMs = (Math.hypot(to.x - sprite.x, to.y - sprite.y) / speed) * 1000;
				walker.restUntil = this.time.now + walkMs + Phaser.Math.Between(min * 1000, max * 1000);
			}
		}
	}

	// The nearest agent or building door within reach, if any; tells the menus when it changes
	private findNear() {
		const { x, y } = this.player;
		let best: { target: Target; distance: number } | null = null;
		const consider = (target: Target, point: Point) => {
			const distance = Math.hypot(point.x - x, point.y - y);
			if (distance <= INTERACT_RADIUS && (!best || distance < best.distance)) best = { target, distance };
		};
		for (const walker of this.walkers) if (!walker.inside) consider({ kind: 'agent', agent: walker.agent }, walker.sprite);
		for (const building of BUILDINGS) consider({ kind: 'building', building }, doorOf(building));
		const target = (best as { target: Target } | null)?.target ?? null;
		const id = (value: Target | null) => (value ? (value.kind === 'agent' ? `a:${value.agent.id}` : `b:${value.building.id}`) : '');
		if (id(target) !== id(this.near)) {
			this.near = target;
			this.bus.emit('near', target);
		}
	}

	private drawDebug() {
		const g = this.debug!;
		g.clear();
		// Reach around everything you can interact with
		const px = 1 / this.cameras.main.zoom; // one screen pixel
		g.lineStyle(px, 0xffff00, 0.6);
		for (const walker of this.walkers) if (!walker.inside) g.strokeCircle(walker.sprite.x, walker.sprite.y, INTERACT_RADIUS);
		for (const building of BUILDINGS) {
			const door = doorOf(building);
			g.strokeCircle(door.x, door.y, INTERACT_RADIUS);
		}
		// Each walking agent's route
		g.lineStyle(px, 0xff00ff, 0.9);
		for (const walker of this.walkers) {
			let from: Point = walker.sprite;
			for (const point of walker.route) {
				g.lineBetween(from.x, from.y, point.x, point.y);
				from = point;
			}
		}
		// The mouse position in the world
		const pointer = this.input.activePointer;
		if (this.pointerInside) {
			const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
			const t = WORLD.tileSize;
			this.bus.emit('pointer', { x: Math.round(world.x), y: Math.round(world.y), col: Math.floor(world.x / t), row: Math.floor(world.y / t) });
		}
	}

	// ——— For the React side ———

	setInputEnabled(enabled: boolean) {
		this.inputEnabled = enabled;
		if (!enabled) this.player?.setVelocity(0, 0);
	}

	// What an agent is doing right now, in words
	statusOf(agentId: string): string {
		const walker = this.walkers.find((w) => w.agent.id === agentId);
		if (!walker) return '';
		const { plan, route } = walker;
		if (walker.inside) return `Working at ${walker.inside.name}`;
		if (plan.kind === 'work') return `On the way to work at ${plan.building.name}`;
		if (plan.kind === 'errand') {
			const where = destinationName(plan.entry);
			const action = plan.entry.action;
			if (route.length) return `Walking to ${where}${action ? ` (${action})` : ''}`;
			return action ? `${action[0].toUpperCase()}${action.slice(1)} at ${where}` : `At ${where}`;
		}
		return route.length ? 'Strolling around town' : 'Taking a break';
	}

	// What an agent is working on right now: its shift's task at work (or on the way), its errand's action, or nothing
	taskOf(agentId: string): string | undefined {
		const plan = this.walkers.find((w) => w.agent.id === agentId)?.plan;
		if (plan?.kind === 'work') return plan.shift.task;
		if (plan?.kind === 'errand' && plan.entry.action) return plan.entry.action[0].toUpperCase() + plan.entry.action.slice(1);
		return undefined;
	}

	// Who lives or works in a building (its `agent`, and anyone whose work is there), and whether they're in now
	occupantsOf(buildingId: string): Occupant[] {
		const building = BUILDINGS.find((b) => b.id === buildingId);
		return this.walkers
			.filter((w) => w.agent.id === building?.agent || w.agent.work?.at === buildingId)
			.map((w) => ({ agent: w.agent, inside: w.inside?.id === buildingId, status: this.statusOf(w.agent.id), task: this.taskOf(w.agent.id) }));
	}
}
