// The schedule engine: turns the clock and an agent's errands and working hours into what it should be doing.
// No Phaser here: just data in, data out.

import { BUILDINGS } from '../config/buildings';
import { HOUSE_STYLES } from '../config/assets';
import { ERRAND_MINUTES, WORLD } from '../config/world';
import type { Agent, Building, Place, Plan, Point, ScheduleEntry, Shift } from '../types';

export const DAY = 24 * 60; // minutes

// '07:45' → 465 (minutes after midnight)
export function parseTime(time: string): number {
	const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
	if (!match) throw new Error(`Asgard: "${time}" is not a time. Use 24-hour HH:MM, e.g. "07:45".`);
	return (Number(match[1]) * 60 + Number(match[2])) % DAY;
}

export const formatTime = (minutes: number) =>
	`${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(Math.floor(minutes) % 60).padStart(2, '0')}`;

export const buildingById = (id: string) => BUILDINGS.find((building) => building.id === id);

// The spot just in front of a building's door
export function doorOf(building: Building): Point {
	const style = HOUSE_STYLES[building.style];
	const t = WORLD.tileSize;
	return { x: building.x + style.door * t + t / 2, y: building.y + style.tiles.length * t + t / 2 };
}

// A place (coordinates or a building id) as coordinates
export function resolvePlace(place: Place): Point {
	if (typeof place !== 'string') return place;
	const building = buildingById(place);
	if (!building) throw new Error(`Asgard: there is no building with the id "${place}".`);
	return doorOf(building);
}

// Where a schedule entry sends the agent
export function destinationOf(entry: ScheduleEntry): Point {
	if (entry.destination) return resolvePlace(entry.destination);
	if (entry.destinationX !== undefined && entry.destinationY !== undefined) return { x: entry.destinationX, y: entry.destinationY };
	throw new Error(`Asgard: the schedule entry at ${entry.time} needs a destination, or destinationX and destinationY.`);
}

// A readable name for an entry's destination ("The Mayor's House", or "200, 300")
export function destinationName(entry: ScheduleEntry): string {
	if (entry.destination) return buildingById(entry.destination)?.name ?? entry.destination;
	return `${entry.destinationX}, ${entry.destinationY}`;
}

// Is `minutes` within [from, to)? Handles ranges that run past midnight.
const within = (minutes: number, from: number, to: number) => (from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to);

// The errand going on at a given time: an entry from its `time` for `duration` minutes. If two overlap, the most
// recently started one wins.
export function errandAt(agent: Agent, minutes: number): ScheduleEntry | undefined {
	let best: { entry: ScheduleEntry; since: number } | undefined;
	for (const entry of agent.schedule ?? []) {
		const from = parseTime(entry.time);
		const to = (from + (entry.duration ?? ERRAND_MINUTES)) % DAY;
		if (!within(minutes, from, to)) continue;
		const since = (minutes - from + DAY) % DAY;
		if (!best || since < best.since) best = { entry, since };
	}
	return best?.entry;
}

// The shift the agent is working right now, if any
export function shiftAt(agent: Agent, minutes: number): Shift | undefined {
	return (agent.work?.hours ?? []).find((shift) => within(minutes, parseTime(shift.from), parseTime(shift.to)));
}

// What the agent should be doing now: an errand first, then work, otherwise free time
export function planAt(agent: Agent, minutes: number): Plan {
	const entry = errandAt(agent, minutes);
	if (entry) return { kind: 'errand', entry };
	const shift = shiftAt(agent, minutes);
	if (agent.work && shift) {
		const building = buildingById(agent.work.at);
		if (!building) throw new Error(`Asgard: ${agent.name} works at "${agent.work.at}", but there is no building with that id.`);
		return { kind: 'work', building, shift };
	}
	return { kind: 'free' };
}

// Plans compare equal when they mean the same thing (so a new plan only starts when something changes)
export const planKey = (plan: Plan) =>
	plan.kind === 'errand' ? `errand:${plan.entry.time}:${plan.entry.destination ?? `${plan.entry.destinationX},${plan.entry.destinationY}`}` : plan.kind === 'work' ? `work:${plan.building.id}:${plan.shift.from}` : 'free';
