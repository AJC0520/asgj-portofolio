// ASCII art for the CV page → src/components/cv/art.ts (the result is committed)
// Each scene is drawn below as a simple picture on black (brighter = denser characters), then every cell of the
// character grid gets the character whose shape is closest to what's drawn there.
// Run with --preview <file.png> to see the result. Needs a monospace font (Consolas, Menlo or DejaVu Sans Mono).
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const W = 1000;
const H = 760;
const CELL_W = 10;
const CELL_H = 20;
const COLS = W / CELL_W;
const ROWS = H / CELL_H;
const FONT = 'Consolas, Menlo, "DejaVu Sans Mono", monospace';
const COLORS = { cream: '#f4efe1', gold: '#e9c85b', orange: '#f08a4b', green: '#7cc79d', red: '#ff5f66', grey: '#b9aebd', olive: '#a9b872' };
const { cream, gold, orange, green, red, grey, olive } = COLORS;

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const rect = (x, y, w, h, fill, o = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" fill-opacity="${o}"/>`;
const poly = (points, fill, o = 1, extra = '') => `<polygon points="${points}" fill="${fill}" fill-opacity="${o}" ${extra}/>`;
const line = (d, stroke, w = 5, o = 1) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round" stroke-linecap="round"/>`;
const solid = (points, fill, o, edge = 5) => poly(points, '#000') + poly(points, fill, o) + line(`M${points.trim().split(/\s+/).join('L')}Z`, fill, edge);

// `palette`: the colours its characters can have. `text`: written straight into the grid, [column, row, text, colour]
const scenes = {
	// NTNU's main building at Gløshaugen: a steep gable between two spired towers, and long wings
	ntnu: {
		palette: [cream, gold, green, grey],
		svg: () => {
			const wing = (x) =>
				solid(`${x},380 ${x + 330},380 ${x + 330},640 ${x},640`, grey, 0.2) +
				solid(`${x + 14},318 ${x + 316},318 ${x + 330},380 ${x},380`, grey, 0.42) +
				range(3, (r) => range(8, (c) => rect(x + 20 + c * 40, 402 + r * 80, 20, 40, '#000') + rect(x + 20 + c * 40, 402 + r * 80, 20, 40, gold, 0.8)));
			const tower = (x) =>
				solid(`${x},250 ${x + 70},250 ${x + 70},640 ${x},640`, cream, 0.32) +
				solid(`${x - 4},250 ${x + 35},60 ${x + 74},250`, green, 0.6) +
				range(4, (r) => rect(x + 25, 282 + r * 80, 20, 40, '#000'));
			return (
				wing(10) + wing(660) +
				solid('370,640 370,330 500,120 630,330 630,640', cream, 0.5) +
				tower(310) + tower(620) +
				range(3, (i) => rect(440 + i * 50, i === 1 ? 260 : 300, 20, i === 1 ? 120 : 80, '#000')) +
				range(5, (i) => rect(410 + i * 40, 420, 20, 40, '#000') + rect(410 + i * 40, 420, 20, 40, gold, 0.8)) +
				`<path d="M430 640V560A70 70 0 0 1 570 560V640Z" fill="#000" stroke="${gold}" stroke-width="7"/>` +
				`<path d="M465 640V575A35 35 0 0 1 535 575V640Z" fill="${gold}" fill-opacity=".45"/>` +
				line('M0 648H1000', cream, 6)
			);
		},
		text: [[46, 34, 'N T N U', cream]],
	},

	// A black Bypost van: pale panel at the back, red mark. Oslo City Hall behind it
	bypost: {
		palette: [cream, gold, red, grey],
		svg: () => {
			const wheel = (x) => `<circle cx="${x}" cy="596" r="74" fill="#000"/><circle cx="${x}" cy="596" r="60" fill="${grey}" fill-opacity=".3" stroke="${cream}" stroke-width="8"/><circle cx="${x}" cy="596" r="24" fill="${cream}" fill-opacity=".8"/>`;
			const mark = (x, y, s) => range(6, (i) => {
				const a = (i * Math.PI) / 3 + 0.4;
				const [px, py] = [x + Math.cos(a) * 42 * s, y + Math.sin(a) * 42 * s];
				return line(`M${x} ${y}L${px} ${py}`, red, 7 * s) + `<circle cx="${px}" cy="${py}" r="${11 * s}" fill="${red}"/>`;
			}) + `<circle cx="${x}" cy="${y}" r="${15 * s}" fill="${red}"/>`;
			const hall = (x) => rect(x, 60, 150, 420, grey, 0.13) + line(`M${x} 480V60H${x + 150}V480`, grey, 4, 0.6) + range(5, (r) => range(3, (c) => rect(x + 25 + c * 40, 100 + r * 60, 20, 20, grey, 0.4)));
			const body = 'M70 590V500Q74 462 118 448L238 424L352 306Q376 284 420 282H850Q900 284 908 330L926 470V590Z';
			return (
				hall(290) + hall(560) + rect(440, 300, 120, 180, grey, 0.1) +
				`<path d="${body}" fill="#000"/><path d="${body}" fill="${cream}" fill-opacity=".13" stroke="${cream}" stroke-width="8" stroke-linejoin="round"/>` +
				`<path d="M268 424L364 326Q378 314 400 314H500V424Z" fill="#000" stroke="${cream}" stroke-width="6"/>` + line('M400 316V424', cream, 5) + line('M300 412L352 356', cream, 4, 0.7) +
				`<path d="M548 314H860L878 424H548Z" fill="#000" stroke="${cream}" stroke-width="6"/>` +
				line('M524 300V580', cream, 4, 0.8) + line('M90 520H190', gold, 14) + line('M560 456H600M440 456H480', cream, 7) +
				poly('830,440 916,440 922,580 868,520', red, 0.75) +
				mark(612, 370, 0.95) + wheel(256) + wheel(762) + line('M0 672H1000', cream, 6)
			);
		},
		text: [[69, 18, 'B Y P O S T', cream], [38, 25, 'BYPOST', cream]],
	},

	// A Norwegian Armed Forces minibus, with mountains across the fjord. Lettering only: the emblem is protected
	minibus: {
		palette: [cream, gold, red, grey, olive],
		svg: () => {
			const wheel = (x) => `<circle cx="${x}" cy="596" r="74" fill="#000"/><circle cx="${x}" cy="596" r="58" fill="${grey}" fill-opacity=".3" stroke="${cream}" stroke-width="8"/><circle cx="${x}" cy="596" r="22" fill="${cream}" fill-opacity=".8"/>`;
			const body = 'M50 590V270Q52 226 96 222H690Q738 224 764 262L842 400L922 430Q952 444 954 480V590Z';
			const pane = (x, w) => `<rect x="${x}" y="262" width="${w}" height="118" rx="10" fill="#000" stroke="${cream}" stroke-width="6"/>` + line(`M${x + 24} 352L${x + 74} 290`, cream, 4, 0.7);
			return (
				poly('0,300 110,130 170,190 290,60 400,190 470,130 600,240 700,110 810,230 890,160 1000,290 1000,480 0,480', grey, 0.1) +
				line('M0 300L110 130L170 190L290 60L400 190L470 130L600 240L700 110L810 230L890 160L1000 290', grey, 5) +
				line('M250 104L280 122L300 100L330 122M676 146L700 160L724 142', cream, 4) +
				`<path d="${body}" fill="#000"/><path d="${body}" fill="${olive}" fill-opacity=".42" stroke="${olive}" stroke-width="9" stroke-linejoin="round"/>` +
				pane(86, 130) + pane(236, 130) + pane(386, 130) +
				`<path d="M546 262H684Q704 264 718 284L776 390H546Z" fill="#000" stroke="${cream}" stroke-width="6"/>` + line('M640 264V388', cream, 5) +
				line('M530 240V580M376 400V580', olive, 5) + line('M50 548H950', olive, 6) + line('M560 430H600', cream, 7) + line('M910 478H944', gold, 16) +
				rect(56, 420, 14, 60, red) + rect(92, 432, 256, 56, '#000') +
				wheel(222) + wheel(782) + line('M0 672H1000', cream, 6)
			);
		},
		text: [[13, 23, 'F O R S V A R E T', cream]],
	},

	// Glasses in front of an optician's letter chart
	glasses: {
		palette: [cream, gold],
		svg: () => {
			const lens = (x) => {
				const d = `M${x} 270Q${x} 210 ${x + 70} 206H${x + 300}Q${x + 372} 210 ${x + 372} 276Q${x + 366} 540 ${x + 186} 544Q${x + 8} 540 ${x} 270Z`;
				return `<path d="${d}" fill="${cream}" fill-opacity=".05" stroke="${gold}" stroke-width="24"/>` + line(`M${x + 42} 330L${x + 104} 244M${x + 54} 372L${x + 146} 244`, cream, 5, 0.8);
			};
			return lens(72) + lens(556) + line('M446 296Q500 240 554 296', gold, 22) + line('M72 262L18 232M928 262L982 232', gold, 22);
		},
		text: [
			[25, 14, 'E', cream], [23, 17, 'F   P', cream], [21, 20, 'T   O   Z', cream], [20, 23, 'L  P  E  D', cream],
			[74, 14, 'E', cream], [72, 17, 'F   P', cream], [70, 20, 'T   O   Z', cream], [69, 23, 'L  P  E  D', cream],
		],
	},

	// Kongsbakken upper secondary school: orange walls, a pale gabled middle and a green spire
	kongsbakken: {
		palette: [cream, orange, green, grey],
		svg: () => {
			const wing = (x) =>
				solid(`${x},440 ${x + 390},440 ${x + 390},640 ${x},640`, orange, 0.36) +
				solid(`${x + 26},340 ${x + 364},340 ${x + 390},440 ${x},440`, grey, 0.22) +
				range(9, (c) => rect(x + 25 + c * 40, 380, 20, 40, '#000') + rect(x + 25 + c * 40, 380, 20, 40, cream, 0.75)) +
				range(2, (r) => range(9, (c) => rect(x + 15 + c * 40, 460 + r * 100, 40, 60, '#000') + rect(x + 25 + c * 40, 460 + r * 100, 20, 60, cream, 0.75)));
			return (
				wing(5) + wing(605) +
				solid('458,300 458,200 542,200 542,300', green, 0.35) + range(3, (i) => rect(470 + i * 25, 222, 10, 58, '#000')) +
				solid('440,200 482,96 518,96 560,200', green, 0.7) + line('M500 96V30', green, 6) +
				solid('394,640 394,360 606,360 606,640', cream, 0.3) +
				solid('376,364 500,262 624,364', cream, 0.2, 9) + poly('430,348 500,292 570,348', orange, 0.75) +
				range(2, (r) => range(3, (c) => rect(420 + c * 60, 400 + r * 80, 40, 60, '#000') + rect(430 + c * 60, 400 + r * 80, 20, 60, cream, 0.9))) +
				range(3, (c) => `<path d="M${418 + c * 60} 640V586A22 22 0 0 1 ${462 + c * 60} 586V640Z" fill="#000" stroke="${orange}" stroke-width="5"/>`) +
				line('M0 648H1000', cream, 6)
			);
		},
		text: [],
	},
};

// ——— Conversion ———

const SX = 5; // samples per cell
const SY = 10;
const render = (body, w, h) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#000"/>${body}</svg>`));
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const GLYPHS = [...' .,:;-_=+*#%@/\\|()[]{}<>^~\'"!iloxOXTLJYVAMWH08'];
const sheet = await render(
	GLYPHS.map((g, i) => `<text x="${i * 40 + 5}" y="30" font-family='${FONT}' font-size="18.2" font-weight="700" fill="#fff">${escape(g)}</text>`).join(''),
	GLYPHS.length * 40, 40,
).greyscale().blur(0.8).raw().toBuffer();
const glyphs = GLYPHS.map((_, i) => {
	const cell = new Float32Array(SX * SY);
	for (let y = 0; y < CELL_H; y++) for (let x = 0; x < CELL_W; x++) cell[((y / 2) | 0) * SX + ((x / 2) | 0)] += sheet[(y + 15) * GLYPHS.length * 40 + i * 40 + 5 + x] / 255 / 4;
	return cell;
});
const RAMP = ' .:-=+*#%@';
const rgb = Object.values(COLORS).map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));

const art = {};
for (const [name, scene] of Object.entries(scenes)) {
	const { data } = await render(scene.svg(), W, H).blur(0.8).removeAlpha().raw().toBuffer({ resolveWithObject: true });
	const chars = [];
	const colors = [];
	for (let row = 0; row < ROWS; row++) {
		for (let col = 0; col < COLS; col++) {
			const cell = new Float32Array(SX * SY);
			const sum = [0, 0, 0];
			for (let y = 0; y < CELL_H; y++) {
				for (let x = 0; x < CELL_W; x++) {
					const at = ((row * CELL_H + y) * W + col * CELL_W + x) * 3;
					cell[((y / 2) | 0) * SX + ((x / 2) | 0)] += Math.max(data[at], data[at + 1], data[at + 2]) / 255 / 4;
					for (let c = 0; c < 3; c++) sum[c] += data[at + c];
				}
			}
			const mean = cell.reduce((a, b) => a + b) / cell.length;
			const spread = Math.sqrt(cell.reduce((a, b) => a + (b - mean) ** 2, 0) / cell.length);
			let char = ' ';
			if (mean > 0.03) {
				if (spread < 0.09) char = RAMP[Math.min(9, Math.round(mean * 9.5))]; // an even tone
				else {
					let best = Infinity;
					glyphs.forEach((glyph, i) => {
						let error = 0;
						for (let k = 0; k < glyph.length; k++) error += (glyph[k] * 1.15 - cell[k]) ** 2;
						if (error < best) [best, char] = [error, GLYPHS[i]];
					});
				}
			}
			const top = Math.max(...sum) || 1;
			const distance = (c) => c.reduce((d, v, i) => d + (v / Math.max(...c) - sum[i] / top) ** 2, 0);
			chars.push(char);
			const palette = scene.palette.map((hex) => Object.values(COLORS).indexOf(hex));
			colors.push(palette.reduce((b, i) => (distance(rgb[i]) < distance(rgb[b]) ? i : b)));
		}
	}
	for (const [col, row, text, color] of scene.text) {
		for (let i = -1; i <= text.length; i++) {
			chars[row * COLS + col + i] = text[i] ?? ' ';
			colors[row * COLS + col + i] = Object.values(COLORS).indexOf(color);
		}
	}
	const rows = (list) => Array.from({ length: ROWS }, (_, r) => list.slice(r * COLS, (r + 1) * COLS).join(''));
	art[name] = { chars: rows(chars), colors: rows(chars.map((c, i) => (c === ' ' ? ' ' : colors[i]))) };
}

await writeFile(
	new URL('../src/components/cv/art.ts', import.meta.url),
	`// Generated by scripts/build-cv-art.mjs
export const COLS = ${COLS};
export const ROWS = ${ROWS};
/** What the digits in \`colors\` stand for */
export const COLORS = ${JSON.stringify(Object.values(COLORS))};
export const ART: Record<string, { chars: string[]; colors: string[] }> = ${JSON.stringify(art, (_, v) => (Array.isArray(v) ? v.map((r) => r.trimEnd()) : v), '\t')};
`,
);

const preview = process.argv.indexOf('--preview');
if (preview > 0) {
	const list = Object.values(art);
	const body = list.map((a, n) => a.chars.flatMap((r, y) => [...r].map((c, x) => (c === ' ' ? '' : `<text x="${(n % 2) * (W + 40) + x * CELL_W}" y="${((n / 2) | 0) * (H + 20) + y * CELL_H + 15}" font-family='${FONT}' font-size="18.2" font-weight="700" fill="${Object.values(COLORS)[a.colors[y][x]]}">${escape(c)}</text>`))).join('')).join('');
	await render(body, 2 * W + 40, Math.ceil(list.length / 2) * (H + 20)).png().toFile(process.argv[preview + 1]);
}
