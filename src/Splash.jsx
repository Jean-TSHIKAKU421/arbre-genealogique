import React, { useEffect, useRef, useState } from 'react';

const TAU = Math.PI * 2;
const COLORS = { wood: '#c9a27a', root: '#9c7b58', leaf: '#58b394', leaf2: '#8fd6b8', gold: '#e0aa45' };
const MIN = 6500; // durée minimale d'affichage (ms)
const MAX = 14000; // garde-fou si le chargement traîne
const SAP = 3300; // moment où la « sève » monte dans l'arbre

const rng = (seed) => {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
};

// Points d'un arbre (tronc, branches, feuillage) et de ses racines, normalisés dans [0,1]
function treePoints() {
  const rand = rng(11);
  const pts = [];

  const seg = (x1, y1, x2, y2, width, kind) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.round(len / 0.005));
    const across = Math.max(1, Math.round(width / 0.006));
    const nx = -(y2 - y1) / len;
    const ny = (x2 - x1) / len;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      for (let k = 0; k < across; k++) {
        const off = (rand() - 0.5) * width;
        pts.push({ x: x1 + (x2 - x1) * t + nx * off, y: y1 + (y2 - y1) * t + ny * off, kind });
      }
    }
  };

  const grow = (x, y, ang, len, width, depth) => {
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    seg(x, y, x2, y2, width, 'wood');
    if (depth === 0) {
      for (let i = 0; i < 34; i++) {
        const a = rand() * TAU;
        const r = Math.pow(rand(), 0.7) * 0.05;
        const q = rand();
        pts.push({ x: x2 + Math.cos(a) * r, y: y2 + Math.sin(a) * r * 0.8, kind: q < 0.1 ? 'gold' : q < 0.55 ? 'leaf' : 'leaf2' });
      }
      return;
    }
    const spread = 0.38 + rand() * 0.22;
    grow(x2, y2, ang - spread, len * (0.74 + rand() * 0.06), width * 0.7, depth - 1);
    grow(x2, y2, ang + spread, len * (0.74 + rand() * 0.06), width * 0.7, depth - 1);
    if (depth > 2 && rand() < 0.35) grow(x2, y2, ang + (rand() - 0.5) * 0.3, len * 0.6, width * 0.6, depth - 2);
  };

  const root = (x, y, ang, len, width, depth) => {
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    seg(x, y, x2, y2, width, 'root');
    if (depth > 0) {
      root(x2, y2, ang - 0.5, len * 0.72, width * 0.65, depth - 1);
      root(x2, y2, ang + 0.5, len * 0.72, width * 0.65, depth - 1);
    }
  };

  grow(0.5, 0.78, -Math.PI / 2, 0.19, 0.04, 5);
  [-0.9, -0.3, 0.3, 0.9].forEach((d) => root(0.5, 0.78, Math.PI / 2 + d, 0.07, 0.018, 3));

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const sx = maxX - minX;
  const sy = maxY - minY;
  const s = 1 / Math.max(sx, sy);
  return pts.map((p) => ({ kind: p.kind, x: (p.x - minX) * s + (1 - sx * s) / 2, y: (p.y - minY) * s + (1 - sy * s) / 2 }));
}

export default function Splash({ onDone, ready = true }) {
  const ref = useRef(null);
  const barRef = useRef(null);
  const readyRef = useRef(ready);
  useEffect(() => { readyRef.current = ready; }, [ready]);
  const [leaving, setLeaving] = useState(false);
  const finished = useRef(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    setLeaving(true);
    setTimeout(onDone, 800);
  };

  useEffect(() => {
    // « Mouvement réduit » : arbre déjà formé, sans animation, mais l'écran reste affiché
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const min = calm ? 2600 : MIN;
    const onKey = (e) => ['Enter', 'Escape', ' '].includes(e.key) && finish();
    window.addEventListener('keydown', onKey);
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    let w, h, box, ox, oy, raf;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      box = Math.min(w * 0.9, h * 0.66);
      ox = (w - box) / 2;
      oy = (h - box) / 2 - h * 0.06;
    };
    resize();
    window.addEventListener('resize', resize);

    const rand = rng(5);
    const byKind = {};
    for (const t of treePoints()) {
      (byKind[t.kind] ||= []).push({
        ...t,
        a: rand() * TAU,
        R: 0.55 + rand() * 0.5,
        curve: (rand() - 0.5) * 0.8,
        delay: (1 - t.y) * 1000 + rand() * 400, // le tronc d'abord, puis la cime
        dur: 1300 + rand() * 500,
        ph: rand() * TAU,
      });
    }

    const t0 = performance.now();
    const frame = (now) => {
      const el = now - t0;
      const t = calm ? 1e5 : el;
      const tt = calm ? 0 : el;
      const k = (el - SAP) / 1700;
      const yw = calm || k < 0 || k > 1.1 ? -9 : 1 - k; // hauteur de la vague de sève (0 = cime)
      ctx.clearRect(0, 0, w, h);
      const far = Math.max(w, h) * 0.6;
      const scale = Math.max(0.8, box / 520);
      for (const [kind, arr] of Object.entries(byKind)) {
        const glow = kind === 'leaf' || kind === 'leaf2' || kind === 'gold';
        ctx.shadowColor = COLORS[kind];
        ctx.shadowBlur = glow ? 9 * scale : 0;
        ctx.fillStyle = COLORS[kind];
        ctx.globalAlpha = kind === 'leaf' || kind === 'leaf2' ? 0.82 + 0.18 * Math.sin(tt * 0.003) : kind === 'gold' ? 0.65 + 0.35 * Math.sin(tt * 0.005 + 1) : 0.95;
        const r = (kind === 'wood' || kind === 'root' ? 1.6 : 2.1) * scale;
        ctx.beginPath();
        for (const p of arr) {
          const e0 = Math.min(1, Math.max(0, (t - p.delay) / p.dur));
          const e = 1 - Math.pow(1 - e0, 3);
          const tx = ox + p.x * box;
          const ty = oy + p.y * box;
          const sx0 = w / 2 + Math.cos(p.a) * p.R * far;
          const sy0 = h / 2 + Math.sin(p.a) * p.R * far;
          const bend = Math.sin(e0 * Math.PI) * p.curve;
          let x = sx0 + (tx - sx0) * e - (ty - sy0) * bend;
          let y = sy0 + (ty - sy0) * e + (tx - sx0) * bend;
          if (e0 === 1 && !calm) {
            x += Math.sin(tt * 0.002 + p.ph) * 0.9;
            y += Math.cos(tt * 0.0022 + p.ph) * 0.9;
          }
          p.cx = x;
          p.cy = y;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, TAU);
        }
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      if (yw > -5) {
        // la sève : une lueur claire qui monte du tronc jusqu'à la cime
        ctx.fillStyle = '#ffeec2';
        for (const arr of Object.values(byKind)) {
          for (const p of arr) {
            const d = Math.abs(p.y - yw);
            if (d > 0.07 || p.cx == null) continue;
            const g = 1 - d / 0.07;
            ctx.globalAlpha = 0.9 * g;
            ctx.beginPath();
            ctx.arc(p.cx, p.cy, 1.8 * scale * (1 + 1.6 * g), 0, TAU);
            ctx.fill();
          }
        }
      }
      ctx.globalAlpha = 1;
      const q = Math.min(1, el / min);
      if (barRef.current) barRef.current.style.transform = `scaleX(${calm ? 1 : Math.min(readyRef.current ? 1 : 0.94, 1 - (1 - q) * (1 - q))})`;
      if ((el > min && readyRef.current) || el > MAX) finish();
      if (!finished.current || el < min + 1500) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
    };
  }, []); // eslint-disable-line

  return (
    <div className={`splash${leaving ? ' leaving' : ''}`} onClick={finish} role="presentation">
      <canvas ref={ref} />
      <div className="splash-brand">
        <h1 className="splash-title" aria-label="Arbre généalogique">
          {[...'Arbre généalogique'].map((c, i) => (
            <i key={i} aria-hidden="true" style={{ animationDelay: `${2000 + i * 55}ms` }}>{c === ' ' ? '\u00a0' : c}</i>
          ))}
        </h1>
        <p className="splash-sub">Votre famille, branche par branche.</p>
        <div className="splash-bar"><span ref={barRef} /></div>
      </div>
      <small className="splash-skip">Cliquez pour passer</small>
    </div>
  );
}
