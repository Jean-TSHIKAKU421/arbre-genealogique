// Modèle : persons {id: personne}, unions {id: couple père+mère avec leurs enfants}.
// Un enfant appartient à UNE seule union (ses parents). Une personne peut avoir plusieurs unions.

export const STATUS = { married: 'Marié·e', partners: 'En couple', divorced: 'Divorcé·e' };

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
export const emptyDb = () => ({ persons: {}, unions: {} });
export const yr = (d) => {
  const m = /^(\d{4})/.exec(d || '');
  return m ? +m[1] : null;
};
export const fullName = (p) => (p ? `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Sans nom' : '—');
export const lifeSpan = (p) => {
  const b = yr(p.birth);
  const d = yr(p.death);
  if (b == null && d == null) return '';
  return `${b ?? '?'} – ${d ?? ''}`.trim();
};

/* ---------- Relations ---------- */
export const unionsOf = (db, id) =>
  Object.values(db.unions).filter((u) => u.fatherId === id || u.motherId === id);
export const parentUnion = (db, id) => {
  const pu = db.persons[id]?.parentUnion;
  return pu ? db.unions[pu] : null;
};
export const parentIds = (db, id) => {
  const u = parentUnion(db, id);
  return u ? [u.fatherId, u.motherId] : [];
};
export const childrenOf = (db, id) => unionsOf(db, id).flatMap((u) => u.children);

export function ancestors(db, id) {
  const seen = new Set();
  const stack = [id];
  while (stack.length) {
    for (const p of parentIds(db, stack.pop())) {
      if (!seen.has(p)) {
        seen.add(p);
        stack.push(p);
      }
    }
  }
  return seen;
}

// Frères/sœurs (complets) et demi-frères/sœurs (un seul parent en commun)
export function siblings(db, id) {
  const pu = parentUnion(db, id);
  if (!pu) return [];
  const seen = new Set([id]);
  const out = [];
  for (const pid of [pu.fatherId, pu.motherId]) {
    for (const u of unionsOf(db, pid)) {
      for (const c of u.children) {
        if (!seen.has(c)) {
          seen.add(c);
          out.push({ id: c, half: u.id !== pu.id });
        }
      }
    }
  }
  return out;
}

/* ---------- Règles d'intégrité ---------- */
const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

export function validate(db) {
  const seenChild = new Set();
  const pairs = new Set();

  for (const p of Object.values(db.persons)) {
    if (p.sex !== 'M' && p.sex !== 'F') return `${fullName(p)} : le sexe doit être Homme ou Femme.`;
    for (const k of ['birth', 'death']) {
      if (p[k] && !DATE_RE.test(p[k])) return `${fullName(p)} : date invalide (format AAAA ou AAAA-MM-JJ).`;
    }
    const b = yr(p.birth);
    const d = yr(p.death);
    if (b != null && d != null && d < b) return `${fullName(p)} ne peut pas être décédé·e avant sa naissance.`;
    if (p.parentUnion && !db.unions[p.parentUnion]) return `${fullName(p)} : parents introuvables.`;
    if (ancestors(db, p.id).has(p.id)) return `${fullName(p)} ne peut pas être son propre ancêtre.`;
  }

  for (const u of Object.values(db.unions)) {
    const f = db.persons[u.fatherId];
    const m = db.persons[u.motherId];
    if (!f || !m) return 'Une union doit avoir un père et une mère.';
    if (f.id === m.id) return 'Une personne ne peut pas s’unir à elle-même.';
    if (f.sex !== 'M') return `${fullName(f)} doit être un homme pour être père.`;
    if (m.sex !== 'F') return `${fullName(m)} doit être une femme pour être mère.`;

    const key = `${f.id}|${m.id}`;
    if (pairs.has(key)) return `${fullName(f)} et ${fullName(m)} sont déjà en union.`;
    pairs.add(key);

    if (ancestors(db, f.id).has(m.id) || ancestors(db, m.id).has(f.id))
      return `${fullName(f)} et ${fullName(m)} sont parents en ligne directe : union impossible.`;
    const pf = parentIds(db, f.id);
    if (pf.length && parentIds(db, m.id).some((x) => pf.includes(x)))
      return `${fullName(f)} et ${fullName(m)} sont frère et sœur (ou demi-frère/sœur) : union impossible.`;

    const fy = yr(f.birth);
    const my = yr(m.birth);
    const fd = yr(f.death);
    const md = yr(m.death);
    for (const cid of u.children) {
      const c = db.persons[cid];
      if (!c) return 'Enfant introuvable.';
      if (seenChild.has(cid)) return `${fullName(c)} ne peut avoir qu’un seul couple de parents.`;
      seenChild.add(cid);
      if (c.parentUnion !== u.id) return `Incohérence de filiation pour ${fullName(c)}.`;
      const cy = yr(c.birth);
      if (cy == null) continue;
      if (fy != null && fy + 12 > cy) return `${fullName(f)} (né en ${fy}) est trop jeune pour être le père de ${fullName(c)} (né·e en ${cy}).`;
      if (my != null && my + 12 > cy) return `${fullName(m)} (née en ${my}) est trop jeune pour être la mère de ${fullName(c)} (né·e en ${cy}).`;
      if (fd != null && cy > fd + 1) return `${fullName(c)} est né·e plus d’un an après le décès de son père.`;
      if (md != null && cy > md) return `${fullName(c)} est né·e après le décès de sa mère.`;
    }
  }
  return null;
}

export function checkImport(obj) {
  if (!obj || typeof obj !== 'object' || !obj.persons || !obj.unions) return 'Fichier invalide.';
  return validate(obj);
}

/* ---------- Mutations (transactionnelles : rejetées si une règle est violée) ---------- */
function tx(db, fn) {
  const d = structuredClone(db);
  try {
    const extra = fn(d) || {};
    const error = validate(d);
    return error ? { error } : { db: d, ...extra };
  } catch (e) {
    return { error: e.message };
  }
}

const opposite = (s) => (s === 'M' ? 'F' : 'M');

function resolve(d, slot, sex) {
  if (slot.id) {
    if (!d.persons[slot.id]) throw new Error('Personne introuvable.');
    return slot.id;
  }
  const x = slot.data;
  if (!(x.firstName || '').trim() && !(x.lastName || '').trim())
    throw new Error('Renseignez au moins un nom ou un prénom.');
  const id = uid();
  d.persons[id] = { notes: '', birthPlace: '', birth: '', death: '', ...x, sex: sex || x.sex || 'M', id, parentUnion: null };
  return id;
}

function mkUnion(d, fatherId, motherId, meta) {
  const id = uid();
  d.unions[id] = { id, fatherId, motherId, status: meta?.status || 'married', date: meta?.date || '', children: [] };
  return id;
}

function link(d, unionId, childId) {
  const c = d.persons[childId];
  if (c.parentUnion) throw new Error(`${fullName(c)} a déjà des parents.`);
  d.unions[unionId].children.push(childId);
  c.parentUnion = unionId;
}

export const addPerson = (db, data) =>
  tx(db, (d) => ({ id: resolve(d, { data }) }));

// Crée (ou choisit) père ET mère d'un coup : pas d'enfant sans père et mère.
export const addParents = (db, childId, fatherSlot, motherSlot, meta) =>
  tx(db, (d) => {
    if (d.persons[childId].parentUnion) throw new Error('Cette personne a déjà des parents.');
    const u = mkUnion(d, resolve(d, fatherSlot, 'M'), resolve(d, motherSlot, 'F'), meta);
    link(d, u, childId);
  });

export const addSibling = (db, personId, slot) =>
  tx(db, (d) => {
    const u = d.persons[personId].parentUnion;
    if (!u) throw new Error('Ajoutez d’abord les parents : un frère ou une sœur partage ses parents.');
    link(d, u, resolve(d, slot));
  });

export const addPartner = (db, personId, slot, meta) =>
  tx(db, (d) => {
    const p = d.persons[personId];
    const partner = resolve(d, slot, opposite(p.sex));
    if (p.sex === 'M') mkUnion(d, p.id, partner, meta);
    else mkUnion(d, partner, p.id, meta);
  });

// choice = { unionId } ou { partner: slot, meta }
export const addChild = (db, personId, choice, childSlot) =>
  tx(db, (d) => {
    let unionId = choice.unionId;
    if (!unionId) {
      const p = d.persons[personId];
      const partner = resolve(d, choice.partner, opposite(p.sex));
      unionId = p.sex === 'M' ? mkUnion(d, p.id, partner, choice.meta) : mkUnion(d, partner, p.id, choice.meta);
    }
    link(d, unionId, resolve(d, childSlot));
  });

export const updatePerson = (db, id, patch) =>
  tx(db, (d) => {
    if (!(patch.firstName || '').trim() && !(patch.lastName || '').trim())
      throw new Error('Renseignez au moins un nom ou un prénom.');
    d.persons[id] = { ...d.persons[id], ...patch, id, parentUnion: d.persons[id].parentUnion };
  });

export const updateUnion = (db, id, patch) =>
  tx(db, (d) => {
    d.unions[id] = { ...d.unions[id], ...patch, id };
  });

export const removeUnion = (db, id) =>
  tx(db, (d) => {
    if (d.unions[id].children.length) throw new Error('Cette union a des enfants : supprimez-les d’abord.');
    delete d.unions[id];
  });

export const removePerson = (db, id) =>
  tx(db, (d) => {
    if (childrenOf(d, id).length) throw new Error('Cette personne a des enfants : supprimez-les d’abord.');
    for (const u of unionsOf(d, id)) delete d.unions[u.id];
    const pu = d.persons[id].parentUnion;
    if (pu) d.unions[pu].children = d.unions[pu].children.filter((c) => c !== id);
    delete d.persons[id];
  });

/* ---------- Tribus ---------- */
// La tribu se transmet par le père (le père prime). Si le père n'en a pas, on prend celle de la mère,
// puis la tribu saisie pour la personne elle-même.
export function effectiveTribe(db, id, depth = 0) {
  const p = db.persons[id];
  if (!p || depth > 60) return '';
  const u = parentUnion(db, id);
  if (u) {
    const t = effectiveTribe(db, u.fatherId, depth + 1) || effectiveTribe(db, u.motherId, depth + 1);
    if (t) return t;
  }
  return (p.tribe || '').trim();
}

export function tribeInfo(db, id) {
  const u = parentUnion(db, id);
  const t = (pid) => (pid ? effectiveTribe(db, pid) : '');
  const fu = u ? parentUnion(db, u.fatherId) : null;
  const mu = u ? parentUnion(db, u.motherId) : null;
  const father = t(u?.fatherId);
  const mother = t(u?.motherId);
  const own = (db.persons[id].tribe || '').trim();
  return {
    tribe: effectiveTribe(db, id),
    father,
    mother,
    inherited: father || mother,
    source: father ? 'père' : mother ? 'mère' : own ? 'saisie' : '',
    paternalGF: fu ? { id: fu.fatherId, tribe: t(fu.fatherId) } : null,
    maternalGF: mu ? { id: mu.fatherId, tribe: t(mu.fatherId) } : null,
  };
}

export const allTribes = (db) =>
  [...new Set(Object.values(db.persons).map((p) => effectiveTribe(db, p.id)).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'fr'));
