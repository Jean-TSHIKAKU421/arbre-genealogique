import React, { useEffect, useMemo, useRef } from 'react';
import { faPerson, faPersonDress } from '@fortawesome/free-solid-svg-icons';
import { STATUS, effectiveTribe, fullName, lifeSpan, parentUnion, unionsOf, yr } from './logic.js';
import { usePhotos } from './photos.js';

const CW = 172; // largeur carte
const GX = 22; // espace horizontal
const PAD = 40;
const DIM = { names: { CH: 54, UH: 44 }, photo: { CH: 108, UH: 108 } };
const PR = 26; // rayon du cercle photo
const PCY = 36; // centre vertical du cercle photo

function ancDepth(db, id, max, d = 0) {
  const u = parentUnion(db, id);
  if (!u || d >= max) return d;
  return Math.max(ancDepth(db, u.fatherId, max, d + 1), ancDepth(db, u.motherId, max, d + 1));
}

function buildDesc(db, id, g, max, key = 'r') {
  const n = { kind: 'person', id, key: `${key}/${id}`, kids: [] };
  if (g < max) {
    for (const u of unionsOf(db, id)) {
      const partner = u.fatherId === id ? u.motherId : u.fatherId;
      const un = { kind: 'union', id: partner, unionId: u.id, key: `${n.key}/u${u.id}`, kids: [] };
      un.kids = u.children.map((c) => buildDesc(db, c, g + 1, max, un.key));
      n.kids.push(un);
    }
  }
  return n;
}

function measure(n) {
  n.kids.forEach(measure);
  const kw = n.kids.reduce((s, k) => s + k.w, 0) + GX * Math.max(0, n.kids.length - 1);
  n.w = Math.max(CW, kw);
}

function layout(db, fid, ancGen, descGen, mode) {
  if (!db.persons[fid]) return null;
  const { CH, UH } = DIM[mode];
  const AH = CH + 46; // pas vertical ancêtres
  const DH = Math.max(CH, UH) + 30; // pas vertical descendants
  const D = ancDepth(db, fid, ancGen);
  const W = Math.pow(2, D) * (CW + GX);
  const root = buildDesc(db, fid, 0, descGen);
  measure(root);
  const total = Math.max(W, root.w) + PAD * 2;
  const oa = (total - W) / 2;
  const fy = PAD + D * AH;
  const cards = [];
  const edges = [];

  const walk = (id, d, i) => {
    const x = oa + ((i + 0.5) * W) / Math.pow(2, d);
    const y = PAD + (D - d) * AH;
    if (d > 0) cards.push({ key: `a${d}-${i}`, kind: 'person', id, x, y });
    const u = d < D ? parentUnion(db, id) : null;
    if (u) {
      [[u.fatherId, 2 * i], [u.motherId, 2 * i + 1]].forEach(([pid, j]) => {
        const px = oa + ((j + 0.5) * W) / Math.pow(2, d + 1);
        const py = PAD + (D - d - 1) * AH;
        edges.push({ x1: px, y1: py + CH, x2: x, y2: y });
        walk(pid, d + 1, j);
      });
    }
  };
  walk(fid, 0, 0);

  const place = (n, x0, lvl) => {
    n.x = x0 + n.w / 2;
    n.y = fy + lvl * DH;
    const kw = n.kids.reduce((s, k) => s + k.w, 0) + GX * Math.max(0, n.kids.length - 1);
    let cur = x0 + (n.w - kw) / 2;
    for (const k of n.kids) {
      place(k, cur, lvl + 1);
      cur += k.w + GX;
    }
  };
  place(root, (total - root.w) / 2, 0);

  let maxLvl = 0;
  const collect = (n, parent, lvl) => {
    maxLvl = Math.max(maxLvl, lvl);
    cards.push({ key: n.key, kind: n.kind, id: n.id, unionId: n.unionId, x: n.x, y: n.y, focus: lvl === 0 });
    if (parent) edges.push({ x1: parent.x, y1: parent.y + (parent.kind === 'union' ? UH : CH), x2: n.x, y2: n.y });
    n.kids.forEach((k) => collect(k, n, lvl + 1));
  };
  collect(root, null, 0);

  return { cards, edges, width: total, height: fy + maxLvl * DH + Math.max(CH, UH) + PAD, cx: total / 2 };
}

function Card({ c, db, onSelect, mode, photos }) {
  const p = db.persons[c.id];
  if (!p) return null;
  const isU = c.kind === 'union';
  const u = isU ? db.unions[c.unionId] : null;
  const photo = mode === 'photo';
  const tribe = effectiveTribe(db, p.id);
  const name = `${isU ? '⚭ ' : ''}${fullName(p)}`;
  const sub = isU
    ? [STATUS[u.status], u.date ? yr(u.date) : ''].filter(Boolean).join(', ')
    : [lifeSpan(p), tribe].filter(Boolean).join(' · ');
  const H = isU ? DIM[mode].UH : DIM[mode].CH;

  // Texte trop long : aligné à gauche, la partie qui déborde est masquée par le clipPath
  const nameLong = name.length * 7.4 > CW - 16;
  const subLong = sub.length * 5.8 > CW - 16;
  const ny = photo ? 80 : isU ? 19 : 23;
  const sy = photo ? 97 : isU ? 35 : 41;

  const src = photo && p.photo ? photos.get(p.photo) : '';
  const icon = p.sex === 'F' ? faPersonDress : faPerson;
  const [iw, ih, , , path] = icon.icon;
  const s = (PR * 1.25) / ih;
  const cx = CW / 2;

  return (
    <g
      className={`card ${p.sex === 'M' ? 'm' : 'f'}${isU ? ' u' : ''}${c.focus ? ' focus' : ''}`}
      transform={`translate(${c.x - CW / 2},${c.y})`}
      onClick={() => onSelect(c.id)}
    >
      <title>{`${fullName(p)}${tribe ? ` — ${tribe}` : ''}`}</title>
      <rect width={CW} height={H} rx={photo ? 12 : isU ? 22 : 8} />
      {photo && (
        <>
          <circle className="ph-bg" cx={cx} cy={PCY} r={PR} />
          {src ? (
            <image
              href={src}
              x={cx - PR}
              y={PCY - PR}
              width={PR * 2}
              height={PR * 2}
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#clip-photo)"
            />
          ) : (
            <path className="ph-icon" d={path} transform={`translate(${cx - (iw * s) / 2} ${PCY - (ih * s) / 2}) scale(${s})`} />
          )}
          <circle className="ph-ring" cx={cx} cy={PCY} r={PR} />
        </>
      )}
      <g clipPath="url(#clip-text)">
        <text x={nameLong ? 10 : cx} y={ny} className="n" style={{ textAnchor: nameLong ? 'start' : 'middle' }}>
          {name}
        </text>
        <text x={subLong ? 10 : cx} y={sy} className="s" style={{ textAnchor: subLong ? 'start' : 'middle' }}>
          {sub}
        </text>
      </g>
    </g>
  );
}

export default function Tree({ db, focusId, onSelect, ancGen, descGen, mode, zoom = 1, onZoom }) {
  const wrap = useRef(null);
  const photos = usePhotos(Object.values(db.persons).map((p) => p.photo));
  const geo = useMemo(() => layout(db, focusId, ancGen, descGen, mode), [db, focusId, ancGen, descGen, mode]);

  useEffect(() => {
    const el = wrap.current;
    if (el && geo) el.scrollTo({ left: geo.cx * zoom - el.clientWidth / 2, top: 0, behavior: 'smooth' });
  }, [focusId]); // eslint-disable-line

  // Le zoom garde le centre de la zone visible
  const prevZoom = useRef(zoom);
  useEffect(() => {
    const el = wrap.current;
    const k = zoom / prevZoom.current;
    prevZoom.current = zoom;
    if (!el || k === 1) return;
    el.scrollLeft = (el.scrollLeft + el.clientWidth / 2) * k - el.clientWidth / 2;
    el.scrollTop = (el.scrollTop + el.clientHeight / 2) * k - el.clientHeight / 2;
  }, [zoom]);

  // Ctrl + molette pour zoomer
  useEffect(() => {
    const el = wrap.current;
    if (!el || !onZoom) return;
    const onWheel = (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      onZoom(e.deltaY < 0 ? 1.1 : 1 / 1.1);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  if (!geo) return null;
  return (
    <div className="tree" ref={wrap}>
      <svg width={geo.width * zoom} height={geo.height * zoom} viewBox={`0 0 ${geo.width} ${geo.height}`}>
        <defs>
          <clipPath id="clip-text">
            <rect x="8" y="0" width={CW - 16} height="200" />
          </clipPath>
          <clipPath id="clip-photo">
            <circle cx={CW / 2} cy={PCY} r={PR} />
          </clipPath>
        </defs>
        {geo.edges.map((e, i) => {
          const m = (e.y1 + e.y2) / 2;
          return <path key={i} className="edge" d={`M${e.x1} ${e.y1}V${m}H${e.x2}V${e.y2}`} />;
        })}
        {geo.cards.map((c) => (
          <Card key={c.key} c={c} db={db} onSelect={onSelect} mode={mode} photos={photos} />
        ))}
      </svg>
    </div>
  );
}
