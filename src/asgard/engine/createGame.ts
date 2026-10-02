// Starts the town inside an element. The React side loads this file only when you enter the town, so Phaser
// (a large library) isn't downloaded until the town opens.

import Phaser from 'phaser';
import { AsgardScene } from './AsgardScene';
import type { Bus } from './bus';

export function createGame(parent: HTMLElement, bus: Bus) {
	const scene = new AsgardScene(bus);

	// Draw at the screen's real pixel density (2× on a Retina screen, 1.25–1.5× on many Windows laptops). Otherwise the
	// browser stretches a smaller canvas to fit, and everything looks blurry. The canvas is then shown at 1/density.
	const density = () => Math.min(window.devicePixelRatio || 1, 3);
	const size = () => ({
		width: Math.max(1, Math.round(parent.clientWidth * density())),
		height: Math.max(1, Math.round(parent.clientHeight * density())),
	});

	const game = new Phaser.Game({
		type: Phaser.AUTO,
		parent,
		pixelArt: true, // crisp pixels when scaled up
		backgroundColor: '#1b2a1b',
		scale: { mode: Phaser.Scale.NONE, ...size(), zoom: 1 / density() },
		physics: { default: 'arcade', arcade: { debug: false } },
		scene,
	});

	// Follow the window (and the density, which changes when the window moves to another screen)
	const observer = new ResizeObserver(() => {
		const { width, height } = size();
		game.scale.setZoom(1 / density());
		game.scale.resize(width, height);
	});
	observer.observe(parent);

	return {
		setInputEnabled: (enabled: boolean) => scene.setInputEnabled(enabled),
		statusOf: (agentId: string) => scene.statusOf(agentId),
		occupantsOf: (buildingId: string) => scene.occupantsOf(buildingId),
		taskOf: (agentId: string) => scene.taskOf(agentId),
		destroy: () => {
			observer.disconnect();
			game.destroy(true);
		},
	};
}

export type Game = ReturnType<typeof createGame>;
