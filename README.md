# Kimball Weeks — Portfolio

Personal portfolio: economics, computation, and design. A fully static site — hand-written HTML and CSS with one dependency-free JavaScript file. No build step, no framework.

## Structure

```
index.html          landing page (hero, work, generative field, about, résumé, gallery)
style.css           the whole design system
main.js             interactions + every canvas drawing
work/               one case study per project
  aiyagari.html
  aci.html
  savings-groups.html
  thesis.html
  weberian-economy.html
assets/             photos, panorama, papers, résumé PDF
```

## Design

Two registers share the page: an **alpine monochrome** register (coal `#0b0d0c`, paper-white type, a black-and-white Sierra Nevada panorama, topographic contour lines) for the hero, marquee, case-study headers, and footer — and a **cream** register (`#f5f2e9` with forest green and brass accents) for everything below the fold. Type is Fraunces (display serif) and Inter (UI). Sage `#9cb5a0` is the green that reads on coal.

All of the artwork is drawn live on `<canvas>`:

- **Hero / dark bands** — marching-squares contour lines over value noise; the hero adds a cursor-following hill and click-to-reseed.
- **Project cards** — one small generative drawing per project (wealth distribution, map, fragility index, county scatter, lifecycle wealth paths), shared between the index cards and the case-study pages via `data-viz` keys.
- **Ten Thousand Random Walks** — a slowly accumulating field of stochastic paths.

## Run locally

Any static server works:

```
python3 -m http.server 4173
```

then open `http://localhost:4173`.

## Deploy (GitHub Pages)

Settings → Pages → deploy from the `main` branch, root folder. `.nojekyll` is included so Pages serves the files as-is.

**Cache note:** `index.html` and the `work/` pages reference `style.css?v=N` and `main.js?v=N`. Bump `N` whenever CSS or JS changes so returning visitors get the new files.

## Housekeeping

- The résumé PDF at `assets/kimball-weeks-resume.pdf` is a copy — re-copy it here when the source résumé is updated.
- All asset filenames are lowercase-hyphenated; keep new ones consistent.
