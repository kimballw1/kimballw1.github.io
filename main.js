/* ============================================================
   Kimball Weeks — Portfolio
   Interaction + generative visuals. No dependencies.
   Palette: cream / forest green / brass.
   ============================================================ */

const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Single source of truth for the canvas art. */
const THEME = {
  inkRGB: "30,34,28",        // dark ink on cream
  greenHex: "#24402e",
  greenRGB: "36,64,46",
  sageRGB: "156,181,160",    // green that reads on coal (hero accent lines)
  brassHex: "#a1854e",
  brassRGB: "161,133,78",
  bronzeRGB: "138,96,44",    // warm alarm tone (ACI cascade)
  deepHex: "#0b0d0c",        // dark panel background (identical to the coal hero)
  deepInkRGB: "239,236,224", // cream ink on the dark panels
};

/* ------------------------------------------------------------
   Utilities
   ------------------------------------------------------------ */
function sizeCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: rect.width, h: rect.height };
}

function gaussian() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/* settles past 1 with a slight overshoot — the "momentum" ease */
function easeOutBack(x) {
  const c1 = 1.10, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function clamp01(x) { return Math.max(0, Math.min(1, x)); }

/* Run an animation loop only while the element is on screen. */
function animateWhileVisible(el, tick) {
  let running = false;
  let raf = null;
  const loop = (t) => {
    tick(t);
    if (running) raf = requestAnimationFrame(loop);
  };
  const io = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !running) {
      running = true;
      raf = requestAnimationFrame(loop);
    } else if (!entry.isIntersecting && running) {
      running = false;
      if (raf) cancelAnimationFrame(raf);
    }
  }, { threshold: 0.05 });
  io.observe(el);
}

/* ------------------------------------------------------------
   Scroll progress + nav state (guarded — subpages lack the bar)
   ------------------------------------------------------------ */
const progressBar = document.getElementById("progressBar");
const nav = document.getElementById("nav");

window.addEventListener("scroll", () => {
  if (progressBar) {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    progressBar.style.width = (max > 0 ? (window.scrollY / max) * 100 : 0) + "%";
  }
  if (nav) nav.classList.toggle("scrolled", window.scrollY > 12);
}, { passive: true });

/* ------------------------------------------------------------
   Reveal on scroll
   ------------------------------------------------------------ */
const revealObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      entry.target.classList.add("visible");
      revealObserver.unobserve(entry.target);
    }
  }
}, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });

document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

/* If the page loads in a background tab, IntersectionObserver and the
   animation timeline are frozen — show everything immediately so the
   first paint is complete when the tab is foregrounded. */
if (document.visibilityState === "hidden") {
  document.querySelectorAll(".reveal, .hero-title .word, .hero-rule").forEach((el) => {
    el.style.transition = "none";
    el.style.animation = "none";
    el.style.opacity = "1";
    el.style.transform = "none";
    el.style.filter = "none";
    el.classList.add("visible");
  });
  // land on the anchor instantly — smooth scrolling never advances
  // while the tab is backgrounded
  if (location.hash) {
    const target = document.querySelector(location.hash);
    if (target) {
      document.documentElement.style.scrollBehavior = "auto";
      target.scrollIntoView();
      document.documentElement.style.scrollBehavior = "";
    }
  }
}

/* gentle stagger inside the work grid */
document.querySelectorAll(".work-grid .card").forEach((card, i) => {
  card.style.setProperty("--d", `${(i % 2) * 0.12}s`);
});

/* ------------------------------------------------------------
   Count-up stats
   ------------------------------------------------------------ */
const statObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const el = entry.target;
    statObserver.unobserve(el);
    const target = parseInt(el.dataset.count, 10);
    if (REDUCED) { el.textContent = target.toLocaleString(); continue; }
    const start = performance.now();
    const dur = 1600;
    const step = (now) => {
      const p = Math.min((now - start) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString();
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}, { threshold: 0.6 });

document.querySelectorAll(".stat-num").forEach((el) => statObserver.observe(el));

/* ------------------------------------------------------------
   Magnetic buttons — restrained
   ------------------------------------------------------------ */
if (!REDUCED && matchMedia("(pointer: fine)").matches) {
  document.querySelectorAll(".magnetic").forEach((btn) => {
    btn.addEventListener("mousemove", (e) => {
      const r = btn.getBoundingClientRect();
      const x = e.clientX - r.left - r.width / 2;
      const y = e.clientY - r.top - r.height / 2;
      btn.style.transform = `translate(${x * 0.08}px, ${y * 0.14}px)`;
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.transform = "";
    });
  });
}

/* ------------------------------------------------------------
   HERO — alpine monochrome: paper-white topographic contours
   etched on coal, with the occasional line in sage or brass.
   On load the terrain swells up with momentum (a slight
   overshoot before it settles) while the contour levels ink
   themselves in one after another. The title acts as a ridge;
   the cursor raises a slow-following hill and gently shifts
   the panorama (parallax). Click the sky to reseed.
   ------------------------------------------------------------ */
(function heroTopo() {
  const canvas = document.getElementById("heroCanvas");
  if (!canvas) return;

  const pano = document.getElementById("panoDrift");
  let { ctx, w, h } = sizeCanvas(canvas);
  const mouse = { x: -9999, y: -9999, sx: -9999, sy: -9999 };
  let seed = Math.random() * 1000;
  let levels = [];
  let born = performance.now();

  const N_LEVELS = 9;
  const INTRO_MS = 2400;

  function reseed() {
    seed = Math.random() * 1000;
    born = performance.now();
    levels = [];
    for (let i = 0; i < N_LEVELS; i++) {
      const v = 0.18 + (i / (N_LEVELS - 1)) * 0.62;
      // paper-white etching on coal; the occasional line runs sage or brass
      const roll = Math.random();
      const rgb = roll < 0.10 ? THEME.brassRGB
        : roll < 0.30 ? THEME.sageRGB
        : THEME.deepInkRGB;
      const alpha = roll < 0.10 ? 0.38
        : roll < 0.30 ? 0.30
        : 0.10 + Math.random() * 0.13;
      levels.push({ v, rgb, alpha });
    }
  }
  reseed();

  /* --- value noise --- */
  function hash(i, j) {
    const n = Math.sin(i * 127.1 + j * 311.7 + seed * 17.23) * 43758.5453;
    return n - Math.floor(n);
  }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = smooth(xf), v = smooth(yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  function distToRect(px, py, r) {
    const dx = Math.max(r.left - px, 0, px - r.right);
    const dy = Math.max(r.top - py, 0, py - r.bottom);
    return Math.sqrt(dx * dx + dy * dy);
  }

  const title = document.querySelector(".hero-title");

  function field(x, y, t, rect, amp) {
    const f = 0.0042;
    let v =
      0.62 * vnoise(x * f + t * 0.016, y * f + t * 0.009) +
      0.28 * vnoise(x * f * 2.13 + 50 + t * 0.011, y * f * 2.13) +
      0.10 * vnoise(x * f * 4.31 + 90, y * f * 4.31 + t * 0.016);
    v *= amp; // intro momentum: terrain rises into place
    if (rect) {
      const d = distToRect(x, y, rect);
      v += amp * 1.1 * Math.exp(-(d * d) / (2 * 60 * 60));
    }
    // the cursor's hill trails behind the pointer — momentum
    if (mouse.sx > -999) {
      const dx = x - mouse.sx, dy = y - mouse.sy;
      v += 0.6 * Math.exp(-(dx * dx + dy * dy) / (2 * 90 * 90));
    }
    return v;
  }

  function draw(tMs) {
    const t = tMs / 1000;
    ctx.clearRect(0, 0, w, h);

    // smooth the cursor hill toward the real pointer
    if (mouse.x > -999) {
      if (mouse.sx < -999) { mouse.sx = mouse.x; mouse.sy = mouse.y; }
      mouse.sx += (mouse.x - mouse.sx) * 0.06;
      mouse.sy += (mouse.y - mouse.sy) * 0.06;
    } else {
      mouse.sx = -9999; mouse.sy = -9999;
    }

    // the range leans away from the pointer, on the same eased follower
    if (pano) {
      pano.style.transform = mouse.sx > -999
        ? `translateX(${(mouse.sx / w - 0.5) * -14}px)`
        : "";
    }

    const introP = REDUCED ? 1 : clamp01((performance.now() - born) / INTRO_MS);
    const amp = easeOutBack(introP);

    const cRect = canvas.getBoundingClientRect();
    const tRect = title ? title.getBoundingClientRect() : null;
    const rect = tRect ? {
      left: tRect.left - cRect.left - 10,
      right: tRect.right - cRect.left + 10,
      top: tRect.top - cRect.top - 6,
      bottom: tRect.bottom - cRect.top + 6,
    } : null;

    const step = Math.max(11, Math.round(w / 120));
    const cols = Math.ceil(w / step) + 1;
    const rows = Math.ceil(h / step) + 1;
    const vals = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        vals[j * cols + i] = field(i * step, j * step, t, rect, amp);
      }
    }

    ctx.lineWidth = 1;
    for (let li = 0; li < levels.length; li++) {
      const level = levels[li];
      // levels ink themselves in one after another during the intro
      const lp = clamp01(introP * (N_LEVELS + 3) / N_LEVELS - li * 0.14);
      if (lp <= 0) continue;
      const L = level.v;
      ctx.strokeStyle = `rgba(${level.rgb},${level.alpha * lp})`;
      ctx.beginPath();
      for (let j = 0; j < rows - 1; j++) {
        for (let i = 0; i < cols - 1; i++) {
          const a = vals[j * cols + i];
          const b = vals[j * cols + i + 1];
          const c = vals[(j + 1) * cols + i + 1];
          const d = vals[(j + 1) * cols + i];
          let idx = 0;
          if (a > L) idx |= 8;
          if (b > L) idx |= 4;
          if (c > L) idx |= 2;
          if (d > L) idx |= 1;
          if (idx === 0 || idx === 15) continue;

          const x = i * step, y = j * step;
          const lerp = (v0, v1) => (L - v0) / (v1 - v0);
          const top = [x + step * lerp(a, b), y];
          const right = [x + step, y + step * lerp(b, c)];
          const bottom = [x + step * lerp(d, c), y + step];
          const left = [x, y + step * lerp(a, d)];

          const seg = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
          switch (idx) {
            case 1: case 14: seg(left, bottom); break;
            case 2: case 13: seg(bottom, right); break;
            case 3: case 12: seg(left, right); break;
            case 4: case 11: seg(top, right); break;
            case 5: seg(top, right); seg(left, bottom); break;
            case 6: case 9: seg(top, bottom); break;
            case 7: case 8: seg(left, top); break;
            case 10: seg(left, top); seg(bottom, right); break;
          }
        }
      }
      ctx.stroke();
    }
  }

  window.addEventListener("resize", () => {
    ({ ctx, w, h } = sizeCanvas(canvas));
    if (REDUCED) draw(0);
  });
  const heroEl = canvas.parentElement;
  heroEl.addEventListener("mousemove", (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  });
  heroEl.addEventListener("mouseleave", () => {
    mouse.x = -9999; mouse.y = -9999;
  });
  heroEl.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) return;
    reseed();
    if (REDUCED) draw(0);
  });

  if (REDUCED) { draw(0); return; }
  // background-tab load: paint one completed frame so the tab isn't blank
  if (document.visibilityState === "hidden") {
    born = performance.now() - INTRO_MS * 2;
    draw(performance.now());
  }
  animateWhileVisible(canvas, draw);
})();

/* ------------------------------------------------------------
   FIELD — "Ten Thousand Random Walks"
   Cream ink on a deep green panel. Click to reseed.
   ------------------------------------------------------------ */
(function field() {
  const canvas = document.getElementById("fieldCanvas");
  if (!canvas) return;

  let { ctx, w, h } = sizeCanvas(canvas);
  const countEl = document.getElementById("fieldCount");
  const TOTAL = 10000;
  let walkers = [];
  let drawn = 0;

  function reseed() {
    ctx.fillStyle = THEME.deepHex;
    ctx.fillRect(0, 0, w, h);
    drawn = 0;
    walkers = Array.from({ length: 60 }, () => newWalker());
  }

  function newWalker() {
    return {
      x: 0,
      y: h * (0.25 + Math.random() * 0.5),
      drift: (Math.random() - 0.5) * 0.14,
      vol: 0.8 + Math.random() * 1.6,
      speed: 1.6 + Math.random() * 2.6,
      brass: Math.random() < 0.07,
      alpha: 0.035 + Math.random() * 0.07,
    };
  }

  window.addEventListener("resize", () => {
    ({ ctx, w, h } = sizeCanvas(canvas));
    reseed();
  });
  canvas.parentElement.addEventListener("click", reseed);
  reseed();

  // background-tab load: pre-render a static field so the tab isn't blank
  if (document.visibilityState === "hidden" && !REDUCED) {
    for (let i = 0; i < 300; i++) {
      const wk = newWalker();
      ctx.strokeStyle = wk.brass
        ? `rgba(${THEME.brassRGB},${wk.alpha * 3})`
        : `rgba(${THEME.deepInkRGB},${wk.alpha})`;
      ctx.beginPath();
      ctx.moveTo(wk.x, wk.y);
      while (wk.x < w) {
        wk.x += wk.speed;
        wk.y += wk.drift + gaussian() * wk.vol;
        ctx.lineTo(wk.x, wk.y);
      }
      ctx.stroke();
    }
    if (countEl) countEl.textContent = "10,000 / 10,000 walks";
  }

  if (REDUCED) {
    for (let i = 0; i < 400; i++) {
      const wk = newWalker();
      ctx.strokeStyle = wk.brass
        ? `rgba(${THEME.brassRGB},${wk.alpha * 3})`
        : `rgba(${THEME.deepInkRGB},${wk.alpha})`;
      ctx.beginPath();
      ctx.moveTo(wk.x, wk.y);
      while (wk.x < w) {
        wk.x += wk.speed;
        wk.y += wk.drift + gaussian() * wk.vol;
        ctx.lineTo(wk.x, wk.y);
      }
      ctx.stroke();
    }
    if (countEl) countEl.textContent = "static mode";
    return;
  }

  animateWhileVisible(canvas, () => {
    // faint wash so old ink settles into the panel
    ctx.fillStyle = "rgba(11,13,12,0.014)";
    ctx.fillRect(0, 0, w, h);

    ctx.lineWidth = 1;
    for (const wk of walkers) {
      const steps = 3;
      ctx.strokeStyle = wk.brass
        ? `rgba(${THEME.brassRGB},${wk.alpha * 3.4})`
        : `rgba(${THEME.deepInkRGB},${wk.alpha})`;
      ctx.beginPath();
      ctx.moveTo(wk.x, wk.y);
      for (let s = 0; s < steps; s++) {
        wk.x += wk.speed;
        wk.y += wk.drift + gaussian() * wk.vol;
        ctx.lineTo(wk.x, wk.y);
      }
      ctx.stroke();

      if (wk.x >= w || wk.y < -40 || wk.y > h + 40) {
        Object.assign(wk, newWalker());
        drawn = Math.min(drawn + 1, TOTAL);
      }
    }
    if (countEl) {
      countEl.textContent = drawn.toLocaleString() + " / " + TOTAL.toLocaleString() + " walks";
    }
  });
})();

/* ------------------------------------------------------------
   PROJECT VISUALS — one small living drawing per project.
   Used by the cards on the index and the strip on subpages.
   ------------------------------------------------------------ */

/* Coarse Africa silhouette, (lon, lat) — enough shape to read as a map */
const AFRICA = [
  [-17, 21], [-16, 28], [-10, 31], [-6, 35], [-2, 36], [10, 37], [11, 34],
  [20, 33], [30, 31.5], [32, 31], [34, 28], [36, 22], [37, 18], [43, 11.5],
  [51, 12], [51, 10.4], [46, 4], [41, -2], [39, -7], [36, -14], [35, -20],
  [33, -26], [28, -33], [20, -35], [18, -33], [17, -29], [12, -18], [12, -6],
  [9, 0], [9, 4], [4, 6], [-5, 5], [-8, 4.5], [-13, 9], [-17, 15],
];
const LON = [-19, 53], LAT = [-37, 39];

function africaXY(lon, lat, w, h, pad) {
  const s = Math.min((w - pad * 2) / (LON[1] - LON[0]), (h - pad * 2) / (LAT[1] - LAT[0]));
  const ox = (w - (LON[1] - LON[0]) * s) / 2;
  const oy = (h - (LAT[1] - LAT[0]) * s) / 2;
  return [ox + (lon - LON[0]) * s, oy + (LAT[1] - lat) * s];
}

function inAfrica(lon, lat) {
  let inside = false;
  for (let i = 0, j = AFRICA.length - 1; i < AFRICA.length; j = i++) {
    const [xi, yi] = AFRICA[i], [xj, yj] = AFRICA[j];
    if ((yi > lat) !== (yj > lat) &&
        lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

const INK = THEME.inkRGB;
const GREEN = THEME.greenRGB;
const BRASS = THEME.brassRGB;
const BRONZE = THEME.bronzeRGB;

const cardDrawers = {
  /* Aiyagari: a wealth distribution settling into shape */
  aiyagari(ctx, w, h, t) {
    ctx.clearRect(0, 0, w, h);
    const bars = 34;
    const bw = w / bars;
    for (let i = 0; i < bars; i++) {
      const x = i / bars;
      const base = Math.exp(-x * 3.2) * 0.8;
      const wig = Math.sin(t / 900 + i * 0.7) * 0.04;
      const bh = Math.max(0.02, base + wig) * h * 0.82;
      ctx.fillStyle = i === 3 ? THEME.greenHex : `rgba(${INK},0.12)`;
      ctx.beginPath();
      ctx.roundRect(i * bw + bw * 0.18, h - bh - 14, bw * 0.64, bh, 2);
      ctx.fill();
    }
  },

  /* ME savings groups: dotted Africa, pulsing pins on Malawi & Uganda */
  me(ctx, w, h, t) {
    ctx.clearRect(0, 0, w, h);
    const pad = 18;

    const stepLon = 1.7, stepLat = 1.7;
    for (let lon = LON[0]; lon <= LON[1]; lon += stepLon) {
      for (let lat = LAT[0]; lat <= LAT[1]; lat += stepLat) {
        if (!inAfrica(lon, lat)) continue;
        const [x, y] = africaXY(lon, lat, w, h, pad);
        const tw = 0.10 + 0.05 * Math.sin(t / 1400 + lon * 0.8 + lat * 0.6);
        ctx.fillStyle = `rgba(${INK},${tw})`;
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const sites = [
      { lon: 32.5, lat: 1.3 },    // Uganda
      { lon: 34.3, lat: -13.5 },  // Malawi
    ];
    const pts = sites.map((s) => africaXY(s.lon, s.lat, w, h, pad));

    ctx.strokeStyle = `rgba(${GREEN},0.55)`;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.quadraticCurveTo(
      (pts[0][0] + pts[1][0]) / 2 + 18, (pts[0][1] + pts[1][1]) / 2,
      pts[1][0], pts[1][1]
    );
    ctx.stroke();
    ctx.setLineDash([]);

    pts.forEach((p, i) => {
      const phase = ((t / 1800 + i * 0.5) % 1);
      const R = 4 + phase * 16;
      ctx.strokeStyle = `rgba(${BRASS},${0.55 * (1 - phase)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p[0], p[1], R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = THEME.brassHex;
      ctx.beginPath();
      ctx.arc(p[0], p[1], 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
  },

  /* ACI: fragility coordinate drifting under a tipping boundary;
     when it crosses, the cascade fires */
  aci(ctx, w, h, t) {
    const THRESH = 0.72;
    if (!this._buf || this._w !== w) {
      this._w = w;
      this._m = 0.35;
      this._flash = 0;
      this._buf = [];
      for (let i = 0; i < Math.floor(w / 4); i++) {
        this._m += 0.012 * (0.38 - this._m) + gaussian() * 0.018;
        if (this._m >= THRESH) this._m = 0.30;
        this._buf.push(this._m);
      }
    }
    this._m += 0.012 * (0.38 - this._m) + gaussian() * 0.018 +
               0.004 * Math.max(0, Math.sin(t / 3000));
    if (this._m >= THRESH) { this._flash = 1; this._m = 0.30; }
    this._buf.push(this._m);
    const maxLen = Math.floor(w / 2);
    if (this._buf.length > maxLen) this._buf.shift();
    this._flash *= 0.94;

    ctx.clearRect(0, 0, w, h);

    if (this._flash > 0.02) {
      ctx.fillStyle = `rgba(${BRONZE},${this._flash * 0.16})`;
      ctx.fillRect(0, 0, w, h);
    }

    const yOf = (v) => h * 0.9 - v * h * 0.8;
    ctx.strokeStyle = `rgba(${BRASS},0.7)`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(14, yOf(THRESH));
    ctx.lineTo(w - 14, yOf(THRESH));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = `rgba(${BRASS},0.75)`;
    ctx.font = "500 10px Inter, -apple-system, sans-serif";
    ctx.fillText("m*", w - 34, yOf(THRESH) - 6);

    ctx.strokeStyle = `rgba(${INK},0.55)`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    this._buf.forEach((v, i) => {
      const x = 14 + (i / (maxLen - 1)) * (w - 28);
      i === 0 ? ctx.moveTo(x, yOf(v)) : ctx.lineTo(x, yOf(v));
    });
    ctx.stroke();

    // live head dot, shading toward bronze as it nears the boundary
    const head = this._buf[this._buf.length - 1];
    const hx = 14 + ((this._buf.length - 1) / (maxLen - 1)) * (w - 28);
    const danger = Math.min(1, Math.max(0, (head - 0.45) / (THRESH - 0.45)));
    const inkArr = INK.split(",").map(Number);
    const brzArr = BRONZE.split(",").map(Number);
    const mix = (a, b) => Math.round(b * danger + a * (1 - danger));
    ctx.fillStyle = `rgba(${mix(inkArr[0], brzArr[0])},${mix(inkArr[1], brzArr[1])},${mix(inkArr[2], brzArr[2])},0.95)`;
    ctx.beginPath();
    ctx.arc(hx, yOf(head), 3.5, 0, Math.PI * 2);
    ctx.fill();
  },

  /* Weberian: county scatter — church persistence vs. new firms, and the fit line */
  weberian(ctx, w, h, t) {
    if (!this._pts || this._w !== w) {
      this._w = w;
      this._pts = Array.from({ length: 70 }, () => {
        const x = Math.random();
        return {
          x,
          y: clamp01(0.28 + x * 0.36 + gaussian() * 0.11),
          r: 1.5 + Math.random() * 1.9,
          ph: Math.random() * Math.PI * 2,
          brass: Math.random() < 0.07,
        };
      });
    }
    ctx.clearRect(0, 0, w, h);
    const px = (v) => 24 + v * (w - 48);
    const py = (v) => h - 26 - v * (h - 64);

    // baseline
    ctx.strokeStyle = `rgba(${INK},0.14)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(0), py(0));
    ctx.lineTo(px(1), py(0));
    ctx.stroke();

    // counties, breathing gently
    for (const p of this._pts) {
      const tw = 0.16 + 0.10 * Math.sin(t / 1600 + p.ph);
      ctx.fillStyle = p.brass
        ? `rgba(${BRASS},${0.55 + 0.2 * Math.sin(t / 1600 + p.ph)})`
        : `rgba(${INK},${tw})`;
      ctx.beginPath();
      ctx.arc(px(p.x), py(p.y), p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // the persistence gradient
    ctx.strokeStyle = `rgba(${GREEN},0.8)`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px(0), py(0.28));
    ctx.lineTo(px(1), py(0.64));
    ctx.stroke();
  },

  /* Thesis: two lifecycle wealth paths — never-bettor vs. bettor from 21 —
     and the retirement scar between them. Stakes leak off the lower path. */
  thesis(ctx, w, h, t) {
    if (!this._drops) this._drops = [];
    ctx.clearRect(0, 0, w, h);

    const L = 18, R = 16, B = h - 22, T = 12;
    const uRet = 0.72; // retirement age (65) on the 21→85 axis
    const px = (u) => L + u * (w - L - R);

    // wealth-by-age hump: accumulate to retirement, then draw down
    const hump = (u) => u <= uRet
      ? Math.pow(u / uRet, 1.7)
      : 1 - 0.8 * Math.pow((u - uRet) / (1 - uRet), 1.3);
    // the scar: opens through the working years, never closes
    const scar = (u) =>
      0.30 * Math.pow(Math.min(u / uRet, 1), 1.35) *
      (1 + 0.06 * Math.sin(t / 1900 + 1.3));
    const breathe = (u, ph) => 1 + 0.014 * Math.sin(t / 1500 + u * 4.5 + ph);
    const yTop = (u) => B - hump(u) * (B - T) * 0.9 * breathe(u, 0);
    const yBet = (u) => B - hump(u) * (1 - scar(u)) * (B - T) * 0.9 * breathe(u, 2.1);

    const N = Math.max(40, Math.floor(w / 5));
    const us = Array.from({ length: N + 1 }, (_, i) => i / N);

    // the gap — brass, the cost of the habit
    ctx.beginPath();
    us.forEach((u, i) => (i === 0 ? ctx.moveTo(px(u), yTop(u)) : ctx.lineTo(px(u), yTop(u))));
    for (let i = N; i >= 0; i--) ctx.lineTo(px(us[i]), yBet(us[i]));
    ctx.closePath();
    ctx.fillStyle = `rgba(${BRASS},0.16)`;
    ctx.fill();

    // age axis
    ctx.strokeStyle = `rgba(${INK},0.14)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(0), B);
    ctx.lineTo(px(1), B);
    ctx.stroke();

    // retirement hairline at 65
    ctx.strokeStyle = `rgba(${BRASS},0.55)`;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(px(uRet), T + 2);
    ctx.lineTo(px(uRet), B);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = `rgba(${BRASS},0.8)`;
    ctx.font = "500 10px Inter, -apple-system, sans-serif";
    ctx.fillText("65", px(uRet) + 5, T + 12);

    // never-bettor path — green
    ctx.strokeStyle = `rgba(${GREEN},0.85)`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    us.forEach((u, i) => (i === 0 ? ctx.moveTo(px(u), yTop(u)) : ctx.lineTo(px(u), yTop(u))));
    ctx.stroke();

    // bettor-from-21 path — ink
    ctx.strokeStyle = `rgba(${INK},0.55)`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    us.forEach((u, i) => (i === 0 ? ctx.moveTo(px(u), yBet(u)) : ctx.lineTo(px(u), yBet(u))));
    ctx.stroke();

    if (w > 340) {
      ctx.font = "500 10px Inter, -apple-system, sans-serif";
      ctx.fillStyle = `rgba(${GREEN},0.75)`;
      ctx.fillText("never bets", px(uRet) - 74, yTop(uRet) - 8);
      ctx.fillStyle = `rgba(${INK},0.55)`;
      ctx.fillText("bets from 21", px(0.4), yBet(0.4) + 16);
    }

    // stakes leaking off the bettor's path in the young years
    if (!REDUCED && Math.random() < 0.07 && this._drops.length < 12) {
      const u = 0.06 + Math.random() * 0.42;
      this._drops.push({ x: px(u), y: yBet(u) + 2, vy: 0.25, a: 0.55 });
    }
    for (const d of this._drops) {
      d.y += d.vy;
      d.vy += 0.02;
      d.a *= 0.965;
      ctx.fillStyle = `rgba(${BRASS},${d.a})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    this._drops = this._drops.filter((d) => d.a > 0.04 && d.y < B - 2);
  },
};

document.querySelectorAll("[data-viz]").forEach((holder) => {
  const kind = holder.dataset.viz;
  const draw = cardDrawers[kind];
  const canvas = holder.querySelector("canvas");
  if (!draw || !canvas) return;

  let { ctx, w, h } = sizeCanvas(canvas);
  window.addEventListener("resize", () => {
    ({ ctx, w, h } = sizeCanvas(canvas));
  });

  if (REDUCED) {
    draw.call(draw, ctx, w, h, 0);
    return;
  }
  // background-tab load: paint one frame so the visual isn't blank
  if (document.visibilityState === "hidden") draw.call(draw, ctx, w, h, 0);
  animateWhileVisible(canvas, (t) => draw.call(draw, ctx, w, h, t));
});

/* ------------------------------------------------------------
   TOPO STRIPS — the hero's contour etching, reprised faintly
   on the other coal bands (case-study headers, the footer).
   Each strip inks in when it first scrolls into view.
   ------------------------------------------------------------ */
(function topoStrips() {
  document.querySelectorAll("canvas.topo-strip").forEach((canvas) => {
    let { ctx, w, h } = sizeCanvas(canvas);
    const seed = Math.random() * 1000;
    let born = null; // stamped on first visible frame

    const hash = (i, j) => {
      const n = Math.sin(i * 127.1 + j * 311.7 + seed * 17.23) * 43758.5453;
      return n - Math.floor(n);
    };
    const smooth = (t) => t * t * (3 - 2 * t);
    function vnoise(x, y) {
      const xi = Math.floor(x), yi = Math.floor(y);
      const u = smooth(x - xi), v = smooth(y - yi);
      const a = hash(xi, yi), b = hash(xi + 1, yi);
      const c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }

    const N_LEVELS = 7;
    const levels = Array.from({ length: N_LEVELS }, (_, i) => {
      const roll = Math.random();
      return {
        v: 0.22 + (i / (N_LEVELS - 1)) * 0.56,
        rgb: roll < 0.12 ? THEME.brassRGB
          : roll < 0.30 ? THEME.sageRGB
          : THEME.deepInkRGB,
        alpha: roll < 0.30 ? 0.15 : 0.055 + Math.random() * 0.06,
      };
    });

    function draw(tMs) {
      const t = tMs / 1000;
      ctx.clearRect(0, 0, w, h);
      if (born === null) born = performance.now();
      const introP = REDUCED ? 1 : clamp01((performance.now() - born) / 2200);

      const step = Math.max(13, Math.round(w / 100));
      const cols = Math.ceil(w / step) + 1;
      const rows = Math.ceil(h / step) + 1;
      const vals = new Float32Array(cols * rows);
      const f = 0.0042;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x = i * step, y = j * step;
          vals[j * cols + i] =
            0.66 * vnoise(x * f + t * 0.010, y * f + t * 0.006) +
            0.34 * vnoise(x * f * 2.13 + 50 + t * 0.008, y * f * 2.13);
        }
      }

      ctx.lineWidth = 1;
      for (let li = 0; li < levels.length; li++) {
        const level = levels[li];
        const lp = clamp01(introP * (N_LEVELS + 3) / N_LEVELS - li * 0.14);
        if (lp <= 0) continue;
        const L = level.v;
        ctx.strokeStyle = `rgba(${level.rgb},${level.alpha * lp})`;
        ctx.beginPath();
        for (let j = 0; j < rows - 1; j++) {
          for (let i = 0; i < cols - 1; i++) {
            const a = vals[j * cols + i];
            const b = vals[j * cols + i + 1];
            const c = vals[(j + 1) * cols + i + 1];
            const d = vals[(j + 1) * cols + i];
            let idx = 0;
            if (a > L) idx |= 8;
            if (b > L) idx |= 4;
            if (c > L) idx |= 2;
            if (d > L) idx |= 1;
            if (idx === 0 || idx === 15) continue;

            const x = i * step, y = j * step;
            const lerp = (v0, v1) => (L - v0) / (v1 - v0);
            const top = [x + step * lerp(a, b), y];
            const right = [x + step, y + step * lerp(b, c)];
            const bottom = [x + step * lerp(d, c), y + step];
            const left = [x, y + step * lerp(a, d)];

            const seg = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
            switch (idx) {
              case 1: case 14: seg(left, bottom); break;
              case 2: case 13: seg(bottom, right); break;
              case 3: case 12: seg(left, right); break;
              case 4: case 11: seg(top, right); break;
              case 5: seg(top, right); seg(left, bottom); break;
              case 6: case 9: seg(top, bottom); break;
              case 7: case 8: seg(left, top); break;
              case 10: seg(left, top); seg(bottom, right); break;
            }
          }
        }
        ctx.stroke();
      }
    }

    window.addEventListener("resize", () => {
      ({ ctx, w, h } = sizeCanvas(canvas));
      if (REDUCED) draw(0);
    });

    if (REDUCED) { draw(0); return; }
    // background-tab load: paint one completed frame so the band isn't bare
    if (document.visibilityState === "hidden") {
      born = performance.now() - 99999;
      draw(0);
    }
    animateWhileVisible(canvas, draw);
  });
})();
