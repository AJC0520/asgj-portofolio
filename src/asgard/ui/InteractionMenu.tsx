// The menu for an agent or a house. Placeholder styling (see .asgard-menu in asgard.css). Closes with Escape, E or the button.
//   Agent: name, role, what it's doing right now, and its current task when it has one (a shift's task or an errand).
//   House: whoever is working inside right now, with their role and the shift's task; anyone who belongs there
//   but is out is listed as elsewhere, with what they're doing instead.

import { useEffect, useRef, useState } from 'react';
import type { Agent, Occupant, Target } from '../types';

type Props = {
	target: Target;
	statusOf: (agentId: string) => string; // live, from the game: "Strolling around town", "Working at …"
	taskOf: (agentId: string) => string | undefined; // live: the shift's task, or the errand's action
	occupantsOf: (buildingId: string) => Occupant[]; // live, from the game
	onClose: () => void;
};

// Asks the game again every half second while the menu is open, so it stays current
function useLive<T>(read: () => T): T {
	const [value, setValue] = useState(read);
	const latest = useRef(read);
	latest.current = read;
	useEffect(() => {
		const timer = setInterval(() => setValue(latest.current()), 500);
		return () => clearInterval(timer);
	}, []);
	return value;
}

function AgentDetails({ agent, task, status }: { agent: Agent; task?: string; status?: string }) {
	return (
		<dl>
			<div>
				<dt>Role</dt>
				<dd>{agent.role}</dd>
			</div>
			{task && (
				<div>
					<dt>Current task</dt>
					<dd>{task}</dd>
				</div>
			)}
			{status && (
				<div>
					<dt>Right now</dt>
					<dd>{status}</dd>
				</div>
			)}
		</dl>
	);
}

function AgentMenu({ agent, statusOf, taskOf }: { agent: Agent; statusOf: Props['statusOf']; taskOf: Props['taskOf'] }) {
	const status = useLive(() => statusOf(agent.id));
	const task = useLive(() => taskOf(agent.id));
	return (
		<>
			<p className="asgard-kicker">Agent</p>
			<h2 id="asgard-menu-title">{agent.name}</h2>
			<AgentDetails agent={agent} task={task} status={status} />
		</>
	);
}

function BuildingMenu({ target, occupantsOf }: { target: Extract<Target, { kind: 'building' }>; occupantsOf: Props['occupantsOf'] }) {
	const { building } = target;
	const occupants = useLive(() => occupantsOf(building.id));
	const inside = occupants.filter((o) => o.inside);
	const away = occupants.filter((o) => !o.inside);
	return (
		<>
			<p className="asgard-kicker">House</p>
			<h2 id="asgard-menu-title">{building.name}</h2>
			{building.description && <p>{building.description}</p>}

			{inside.map(({ agent, task }) => (
				<section key={agent.id} className="asgard-occupant">
					<h3>
						{agent.name} <span className="asgard-badge">Working inside</span>
					</h3>
					<AgentDetails agent={agent} task={task} />
				</section>
			))}

			{away.map(({ agent, status }) => (
				<p key={agent.id} className="asgard-muted">
					{agent.name} is elsewhere right now{status ? ` (${status.charAt(0).toLowerCase()}${status.slice(1)})` : ''}.
				</p>
			))}

			{!occupants.length && <p className="asgard-muted">Nobody lives or works here yet.</p>}
		</>
	);
}

export function InteractionMenu({ target, statusOf, taskOf, occupantsOf, onClose }: Props) {
	const close = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		close.current?.focus();
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape' || e.key === 'e' || e.key === 'E') {
				e.preventDefault();
				onClose();
			}
		};
		addEventListener('keydown', onKey);
		return () => removeEventListener('keydown', onKey);
	}, [onClose]);

	return (
		<div className="asgard-menu" role="dialog" aria-labelledby="asgard-menu-title">
			{target.kind === 'agent' ? (
				<AgentMenu agent={target.agent} statusOf={statusOf} taskOf={taskOf} />
			) : (
				<BuildingMenu target={target} occupantsOf={occupantsOf} />
			)}

			<button type="button" className="asgard-button small" ref={close} onClick={onClose}>
				Close <kbd>Esc</kbd>
			</button>
		</div>
	);
}
