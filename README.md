# Kimball Weeks — Portfolio

Personal portfolio: economics, computation, and design. A fully static site–HTML and CSS with one dependency-free JavaScript file. No build step, no framework.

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

## Run locally

Any static server works:

```
python3 -m http.server 4173
```

then open `http://localhost:4173`.
