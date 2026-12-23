# Asgeir Jacobsen — Portfolio

Personal portfolio site for Asgeir Jacobsen, Informatics student at NTNU. Built with [Astro](https://astro.build), no UI framework, and almost no dependencies. The motion is written by hand in CSS, canvas and SVG.

The site is a work in progress: projects are on the way, and it isn't made for phones yet (phone visitors get a small notice saying so).

## Highlights

- **Type-built name.** The name in the hero is drawn on a canvas as a grid of small monospace characters, clipped to the letter shapes. The characters scramble in from left to right, flicker now and then, and scramble around the cursor.
- **Name → heading morph.** As you scroll, the name's characters break loose, drift down and condense into the About heading. It's tied to the scroll position, so scrolling back up reverses it.
- **Tromsø at night.** The hero background is a faint street map of Tromsø built from OpenStreetMap data. A small light drives a random route through the streets every few seconds.
- **GitHub activity easter egg.** Hovering the GitHub icon reveals the real contribution calendar, fetched at build time, in a wave that comes out of the icon.
- **CV in reverse gear.** The CV starts now and goes back in time, while a road map of Norway zooms into each city, shows something from it in ASCII art, and zooms out to drive on. The button opens the PDF version, `public/asgeir-jacobsen-cv.pdf`; replace that file to update it.
- **Projects.** A list of coloured bands, empty for now. Clicking one slides its project page in from the right (see [Projects](#projects)).
- **Small details.** A cursor blob that trails the pointer, a navigation underline that turns into an arrow toward the hovered item, and a Contact link that copies the email address. `prefers-reduced-motion` is respected everywhere, and animations pause when they are off screen.

## Projects

The list and the sliding project pane live in `src/components/Projects.astro`. The list is empty for now. Each project has a year, name, description, tags (with logos from `src/components/projects/logos.ts`), links, its colours (`accent` and `onAccent`) and optionally its own page component. Each project has its own address (`#projects/<slug>`), so links and the back button work.

To add a project: add an entry to the list in `Projects.astro`. Without a `component` it gets a simple generic page; to give it its own, make a component in `src/components/projects/` and set `component`. Mark its title with `data-detail-title` and `tabindex="-1"` so it gets focus when the page opens. Screenshots go in `src/assets/` so Astro can optimise them.

## Colour palette

Palette from [Coolors](https://coolors.co/palette/04151f-183a37-efd6ac-c44900-432534). Defined as CSS custom properties in `src/layouts/Layout.astro` (`:root`). Components use the role tokens, and new pages or sections can use the named colours.

| Colour | Hex | Token | Used for |
| :-- | :-- | :-- | :-- |
| Ink Black | `#04151f` | `--color-ink-black` | Hero (`--color-hero`) |
| Burnt Orange | `#c44900` | `--color-burnt-orange` | About (`--color-about`) |
| Dark Slate Grey | `#183a37` | `--color-dark-slate-grey` | Projects (`--color-projects`) |
| Wheat | `#efd6ac` | `--color-wheat` | Map and details on the CV |
| Midnight Violet | `#432534` | `--color-midnight-violet` | CV (`--color-cv`) |

### Project colours

A second palette for the Projects section, one colour per project (the `accent` and `onAccent` fields in `src/components/Projects.astro`). Also defined in `:root`.

| Colour | Hex | Token |
| :-- | :-- | :-- |
| Dark Walnut | `#582f0e` | `--color-dark-walnut` |
| Saddle Brown | `#7f4f24` | `--color-saddle-brown` |
| Toffee Brown | `#936639` | `--color-toffee-brown` |
| Camel | `#a68a64` | `--color-camel` |
| Khaki Beige | `#b6ad90` | `--color-khaki-beige` |
| Dry Sage | `#c2c5aa` | `--color-dry-sage` |
| Dry Sage 2 | `#a4ac86` | `--color-dry-sage-2` |
| Dusty Olive | `#656d4a` | `--color-dusty-olive` |
| Ebony | `#414833` | `--color-ebony` |
| Charcoal Brown | `#333d29` | `--color-charcoal-brown` |

Light colours (Camel, Khaki Beige, Dry Sage, Dry Sage 2) need dark text, like Charcoal Brown; the rest work with the cream text. A project can also use a colour of its own.

A section can also tint the fixed header while it's underneath it: `data-header-color="var(--color-…)"`.

### Palettes tried before

Kept here so you can switch back. Paste one into the `:root` block and point the role tokens at it.

- **Deep space:** Deep Space Blue `#003049` (hero) · Flag Red `#d62828` (about) · Princeton Orange `#f77f00` · Sunflower Gold `#fcbf49` · Vanilla Custard `#eae2b7`
- **Teal:** Teal `#177e89` · Dark Teal `#084c61` · Scarlet Rush `#db3a34` · Sunflower Gold `#ffc857` · Graphite `#323031` (never applied)

## Getting started

Requires Node.js 22.12 or newer.

```sh
npm install
npm run dev        # http://localhost:4321
```

| Command           | Action                                         |
| :---------------- | :--------------------------------------------- |
| `npm run dev`     | Start the dev server at `localhost:4321`       |
| `npm run build`   | Build the production site to `./dist/`         |
| `npm run preview` | Preview the production build locally           |

### GitHub activity (optional)

The activity grid uses your real GitHub contributions when a token is available. Otherwise it falls back to mock data, so the site builds either way.

1. Create a [fine-grained personal access token](https://github.com/settings/personal-access-tokens). Set repository access to **Public repositories (read-only)** and leave all permissions at **No access**.
2. Add it to a `.env` file in the project root. The file is git-ignored.

   ```sh
   GITHUB_TOKEN=github_pat_...
   ```

The calendar belongs to the token's owner, so there's no username to configure. Contributions to private repositories only appear if "Include private contributions on my profile" is enabled in your GitHub settings.

## Tromsø map

The map and the car routes are generated once and committed as static files, so visitors never contact OpenStreetMap.

```sh
node scripts/build-map.mjs      # downloads streets + coastline → public/tromso-map.svg
node scripts/build-routes.mjs   # chains streets into drives   → public/tromso-routes.json
```

To show a different area, change `BBOX` in `scripts/build-map.mjs`, then run both scripts again, in that order. The public servers that supply the map data are often busy, so the script tries several mirrors. If all of them fail, wait a minute and try again.

## CV

The text is in `src/pages/cv.astro`. Each stop is a city with its jobs, studies and volunteering, newest first. The outline of Norway, the cities and the roads between them are generated once by `node scripts/build-norway.mjs`; to add a city, add it and its drives there and run the script again. The ASCII art is drawn as simple pictures in `scripts/build-cv-art.mjs`, which turns them into characters; a group of entries picks its scene with `art`.

## Project structure

```text
public/
  tromso-map.svg          Street map line art (generated)
  tromso-routes.json      Car routes (generated)
scripts/
  build-map.mjs           OpenStreetMap → SVG
  build-routes.mjs        SVG → drivable routes
  build-norway.mjs        Natural Earth → outline for the CV map
  build-cv-art.mjs        Drawings → ASCII art for the CV
src/
  layouts/Layout.astro    <head>, metadata, palette, global styles; header, cursor blob and phone notice
  pages/index.astro       The page: hero, About and Projects
  pages/cv.astro          The CV
  assets/                 Images, optimised at build time (portrait)
  scripts/sweep.ts        The colour sweep between pages
  components/
    Header.astro          Navigation, profile links, Contact (copies the email), CV
    Hero.astro            Intro, scroll hint, map background
    Name.astro            Canvas name built from characters
    NameMorph.astro       Scroll transition from the name to the About heading
    MapCanvas.astro       Tromsø street map and the light driving through it
    MapSpotlight.astro    The cursor as a torch over the map
    About.astro           About section
    CharHeading.astro     Headings with a character grid behind them
    CharPortrait.astro    The portrait drawn in characters
    ActivityGrid.astro    GitHub contribution calendar easter egg
    CursorBlob.astro      Cursor follower
    PhoneNotice.astro     "Not made for phones yet" note on small screens
    Projects.astro        Project list and the sliding project pane
    cv/                   The CV's road map and ASCII art
    projects/             Tool logos for the project tags; project page components go here
    archive/              Earlier experiments, kept for reference (not used)
```

## Deploying

The site is fully static: deploy `dist/` to any static host (Vercel, Netlify, GitHub Pages, …).

- **Environment:** add `GITHUB_TOKEN` as an environment variable or secret on the host. Without it, the deployed site shows the mock activity grid.
- **Keep the activity grid current:** GitHub data is fetched at build time, so schedule a daily rebuild, for example with a deploy hook called from a scheduled GitHub Action.
- **Link previews:** the canonical URL and Open Graph tags use `site` in `astro.config.mjs`, so change it if the domain changes. The preview image is `public/og.png` (1200 × 630).

## License

The source code is licensed under the [MIT License](LICENSE): feel free to learn from it and reuse it. Personal content (name, bio, CV, photos, project write-ups) is © Asgeir Jacobsen, all rights reserved. If you fork the site, please swap in your own. See [LICENSE](LICENSE) for details.

## Credits

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available under the ODbL.
- Outline of Norway: [Natural Earth](https://www.naturalearthdata.com) (public domain).
- Typeface: [Inter Tight](https://fonts.google.com/specimen/Inter+Tight), under the SIL Open Font License.
- Tool logos: [Simple Icons](https://simpleicons.org) (CC0).
