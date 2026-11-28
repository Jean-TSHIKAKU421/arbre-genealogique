import React, { useEffect, useMemo, useState } from 'react';
import {
  faBars, faChevronLeft, faChevronRight, faCircleInfo, faFont, faImage, faMagnifyingGlassMinus, faMagnifyingGlassPlus, faMoon, faSun,
} from '@fortawesome/free-solid-svg-icons';
import * as L from './logic.js';
import Tree from './Tree.jsx';
import ActionModal from './Forms.jsx';
import Splash from './Splash.jsx';
import { Avatar, Icon } from './Avatar.jsx';

const byName = (a, b) => L.fullName(a).localeCompare(L.fullName(b), 'fr');

function usePersisted(key, init) {
  const [v, setV] = useState(() => {
    try { return localStorage.getItem(key) ?? init; } catch { return init; }
  });
  const set = (x) => {
    setV(x);
    try { localStorage.setItem(key, x); } catch { /* ignore */ }
  };
  return [v, set];
}

export default function App() {
  const [db, setDb] = useState(L.emptyDb());
  const [loaded, setLoaded] = useState(false);
  const [sel, setSel] = useState(null);
  const [modal, setModal] = useState(null);
  const [q, setQ] = useState('');
  const [ancGen, setAncGen] = useState(3);
  const [descGen, setDescGen] = useState(3);
  const [zoom, setZoom] = useState(1);
  const zoomBy = (f) => setZoom((z) => Math.min(2, Math.max(0.3, Math.round(z * f * 100) / 100)));
  const [notice, setNotice] = useState('');
  const [splash, setSplash] = useState(true);
  const [update, setUpdate] = useState(null);
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [mode, setMode] = usePersisted('viewMode', 'names');
  const [theme, setTheme] = usePersisted('theme', document.documentElement.dataset.theme || 'light');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Chargement / sauvegarde automatique
  useEffect(() => {
    (async () => {
      const saved = window.api ? await window.api.load() : JSON.parse(localStorage.getItem('arbre') || 'null');
      if (saved && !L.checkImport(saved)) {
        setDb(saved);
        setSel(Object.keys(saved.persons)[0] || null);
      }
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      if (window.api) window.api.save(db);
      else localStorage.setItem('arbre', JSON.stringify(db));
    }, 300);
    return () => clearTimeout(t);
  }, [db, loaded]);

  // Mises à jour : au démarrage, dès que la connexion revient, puis toutes les 4 h
  useEffect(() => {
    if (!loaded || splash || !window.api) return;
    runCheck();
    const online = () => runCheck();
    window.addEventListener('online', online);
    const timer = setInterval(() => runCheck(), 4 * 60 * 60 * 1000);
    const off = window.api.onUpdateStatus((st) => {
      if (st.state === 'error') return;
      setUpdate((u) => ({
        mode: 'auto',
        ...(u || {}),
        state: st.state,
        percent: st.percent ?? u?.percent ?? 0,
        latest: st.version || u?.latest,
        hidden: st.state === 'ready' ? false : u?.hidden,
      }));
    });
    return () => {
      window.removeEventListener('online', online);
      clearInterval(timer);
      off?.();
    };
  }, [loaded, splash]); // eslint-disable-line

  // Applique une mutation de logic.js ; renvoie un message d'erreur ou null
  const act = (fn) => {
    const r = fn(db);
    if (r.error) return r.error;
    setDb(r.db);
    if (r.id) setSel(r.id);
    setModal(null);
    return null;
  };

  const people = useMemo(() => Object.values(db.persons).sort(byName), [db]);
  const shown = people.filter((p) =>
    `${L.fullName(p)} ${L.effectiveTribe(db, p.id)}`.toLowerCase().includes(q.toLowerCase()));
  const person = sel ? db.persons[sel] : null;

  const flash = (msg, ok = false) => {
    setNotice({ msg, ok });
    setTimeout(() => setNotice(null), 4000);
  };

  const runCheck = async (manual = false) => {
    const r = await window.api?.checkUpdate();
    if (!r) return;
    if (r.error) {
      if (manual) flash(r.error);
      return;
    }
    if (r.newer) {
      setUpdate((u) =>
        u?.state === 'ready' && u.latest === r.latest
          ? u
          : { ...r, state: r.mode === 'auto' ? 'downloading' : 'available', percent: 0, hidden: u?.latest === r.latest ? u.hidden : false });
    } else if (manual) {
      flash(`Vous avez la dernière version (${r.current}).`, true);
    }
  };

  const remove = (fn, label) => {
    if (!window.confirm(label)) return;
    const r = fn(db);
    if (r.error) return flash(r.error);
    setDb(r.db);
    if (sel && !r.db.persons[sel]) setSel(Object.keys(r.db.persons)[0] || null);
  };

  const doImport = async () => {
    const data = window.api ? await window.api.importFile() : null;
    if (!data) return;
    const err = L.checkImport(data);
    if (err) return flash(err);
    if (!window.confirm('Remplacer l’arbre actuel par le fichier importé ?')) return;
    setDb(data);
    setSel(Object.keys(data.persons)[0] || null);
  };

  const Link = ({ id }) => (
    <button className="link" onClick={() => setSel(id)}>
      {L.fullName(db.persons[id])} <small>{L.lifeSpan(db.persons[id])}</small>
    </button>
  );

  const pu = person ? L.parentUnion(db, person.id) : null;
  const sibs = person ? L.siblings(db, person.id) : [];
  const unions = person ? L.unionsOf(db, person.id) : [];
  const ti = person ? L.tribeInfo(db, person.id) : null;
  const rightOpen = !!person && showRight;
  const columns = [showLeft && '270px', '1fr', rightOpen && '340px'].filter(Boolean).join(' ');

  const gfLine = (label, g) =>
    g && (
      <li>
        {label} : <Link id={g.id} />
        {g.tribe && <> — {g.tribe}</>}
      </li>
    );

  return (
    <div className="app" style={{ gridTemplateColumns: columns }}>
      {showLeft && (
        <aside className="side">
          <div className="side-head">
            <h1>Arbre généalogique</h1>
            <button className="icon-btn" title="Masquer la liste" aria-label="Masquer la liste" onClick={() => setShowLeft(false)}>
              <Icon def={faChevronLeft} />
            </button>
          </div>
          <input className="search" placeholder="Rechercher un nom ou une tribu" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul>
            {shown.map((p) => (
              <li key={p.id}>
                <button className={`row ${p.sex === 'M' ? 'm' : 'f'}${p.id === sel ? ' on' : ''}`} onClick={() => setSel(p.id)}>
                  {mode === 'photo' && <Avatar person={p} size={26} />}
                  <span className="nm">{L.fullName(p)}</span>
                  <small>{L.lifeSpan(p)}</small>
                </button>
              </li>
            ))}
          </ul>
          <div className="side-actions">
            <button className="primary" onClick={() => setModal({ kind: 'root' })}>Nouvelle personne</button>
            <div className="pair">
              <button className="ghost" onClick={() => window.api?.exportFile(db)}>Exporter</button>
              <button className="ghost" onClick={doImport}>Importer</button>
            </div>
            {window.api && <button className="ghost" onClick={() => runCheck(true)}>Rechercher une mise à jour</button>}
          </div>
        </aside>
      )}

      <main className="main">
        {update && !update.hidden && (
          <div className="update-banner" role="status">
            {update.state === 'downloading' ? (
              <span>Téléchargement de la version <strong>{update.latest}</strong> en arrière-plan… {update.percent} %</span>
            ) : update.state === 'ready' ? (
              <>
                <span>La version <strong>{update.latest}</strong> est prête : elle s’installera à la fermeture de l’application.</span>
                <button className="primary" onClick={() => window.api.installUpdate()}>Redémarrer maintenant</button>
                <button className="ghost" onClick={() => setUpdate((u) => ({ ...u, hidden: true }))}>Plus tard</button>
              </>
            ) : (
              <>
                <span>La version <strong>{update.latest}</strong> est disponible (vous avez la {update.current}).</span>
                <button className="primary" onClick={() => window.api.openExternal(update.url)}>Télécharger</button>
                <button className="ghost" onClick={() => setUpdate((u) => ({ ...u, hidden: true }))}>Plus tard</button>
              </>
            )}
          </div>
        )}
        <div className="toolbar">
          {!showLeft && (
            <button className="icon-btn" onClick={() => setShowLeft(true)}>
              <Icon def={faBars} /> Liste
            </button>
          )}
          {person && (
            <>
              <label>Ascendants
                <select value={ancGen} onChange={(e) => setAncGen(+e.target.value)}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
                </select>
              </label>
              <label>Descendants
                <select value={descGen} onChange={(e) => setDescGen(+e.target.value)}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
                </select>
              </label>
              <div className="seg small" role="group" aria-label="Affichage des cartes">
                <button className={mode === 'names' ? 'on' : ''} onClick={() => setMode('names')}>
                  <Icon def={faFont} /> Noms
                </button>
                <button className={mode === 'photo' ? 'on' : ''} onClick={() => setMode('photo')}>
                  <Icon def={faImage} /> Photos
                </button>
              </div>
              <div className="zoom" role="group" aria-label="Zoom">
                <button className="icon-btn" title="Dézoomer" aria-label="Dézoomer" onClick={() => zoomBy(1 / 1.2)} disabled={zoom <= 0.3}>
                  <Icon def={faMagnifyingGlassMinus} />
                </button>
                <button className="icon-btn pct" title="Revenir à 100 %" onClick={() => setZoom(1)}>
                  {Math.round(zoom * 100)} %
                </button>
                <button className="icon-btn" title="Zoomer" aria-label="Zoomer" onClick={() => zoomBy(1.2)} disabled={zoom >= 2}>
                  <Icon def={faMagnifyingGlassPlus} />
                </button>
              </div>
            </>
          )}
          <span className="spacer" />
          <button
            className="icon-btn"
            title={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
            aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            <Icon def={theme === 'dark' ? faSun : faMoon} />
          </button>
          {person && !showRight && (
            <button className="icon-btn" onClick={() => setShowRight(true)}>
              <Icon def={faCircleInfo} /> Détails
            </button>
          )}
        </div>

        {person ? (
          <Tree db={db} focusId={person.id} onSelect={setSel} ancGen={ancGen} descGen={descGen} mode={mode} zoom={zoom} onZoom={zoomBy} />
        ) : (
          <div className="empty">
            <h2>Votre arbre est vide</h2>
            <p>Créez une première personne, puis ajoutez ses parents, ses frères et sœurs, ses conjoints et ses enfants.</p>
            <button className="primary" onClick={() => setModal({ kind: 'root' })}>Créer la première personne</button>
          </div>
        )}
        {notice && <div className={`toast${notice.ok ? ' ok' : ''}`} role="alert">{notice.msg}</div>}
      </main>

      {rightOpen && (
        <aside className="detail">
          <div className="detail-head">
            <Avatar person={person} size={64} />
            <h2>{L.fullName(person)}</h2>
            <button className="icon-btn" title="Masquer les détails" aria-label="Masquer les détails" onClick={() => setShowRight(false)}>
              <Icon def={faChevronRight} />
            </button>
          </div>
          <p className="meta">
            {person.sex === 'M' ? 'Homme' : 'Femme'}
            {person.birth && ` · né·e le ${person.birth}`}
            {person.birthPlace && ` à ${person.birthPlace}`}
            {person.death && ` · décédé·e le ${person.death}`}
          </p>
          {person.notes && <p className="notes">{person.notes}</p>}
          <div className="pair">
            <button className="ghost" onClick={() => setModal({ kind: 'edit', personId: person.id })}>Modifier</button>
            <button className="danger" onClick={() => remove((d) => L.removePerson(d, person.id), `Supprimer ${L.fullName(person)} ?`)}>Supprimer</button>
          </div>

          <h3>Tribu</h3>
          {ti.tribe ? (
            <p className="tribe-line">
              <strong>{ti.tribe}</strong>
              {ti.source === 'père' && <small> · héritée de son père</small>}
              {ti.source === 'mère' && <small> · héritée de sa mère (le père n’en a pas)</small>}
            </p>
          ) : (
            <p className="none">Aucune tribu renseignée</p>
          )}
          {(ti.father || ti.mother || ti.paternalGF?.tribe || ti.maternalGF?.tribe) && (
            <ul className="plain">
              {ti.father && <li>Père : {ti.father}</li>}
              {ti.mother && <li>Mère : {ti.mother}</li>}
              {gfLine('Grand-père paternel', ti.paternalGF)}
              {gfLine('Grand-père maternel', ti.maternalGF)}
            </ul>
          )}

          <h3>Parents</h3>
          {pu ? (
            <ul className="plain">
              <li><Link id={pu.fatherId} /></li>
              <li><Link id={pu.motherId} /></li>
            </ul>
          ) : (
            <button className="add" onClick={() => setModal({ kind: 'parents', personId: person.id })}>Ajouter les parents</button>
          )}

          <h3>Frères et sœurs</h3>
          <ul className="plain">
            {sibs.map((s) => (
              <li key={s.id}><Link id={s.id} />{s.half && <em> demi-</em>}</li>
            ))}
            {!sibs.length && <li className="none">Aucun</li>}
          </ul>
          {pu ? (
            <button className="add" onClick={() => setModal({ kind: 'sibling', personId: person.id })}>Ajouter un frère ou une sœur</button>
          ) : (
            <p className="hint">Ajoutez d’abord les parents pour créer des frères et sœurs.</p>
          )}

          <h3>Unions et enfants</h3>
          {unions.map((u) => {
            const pid = u.fatherId === person.id ? u.motherId : u.fatherId;
            return (
              <div className="union" key={u.id}>
                <div className="union-head">
                  <Link id={pid} />
                  <small>{[L.STATUS[u.status], u.date && L.yr(u.date)].filter(Boolean).join(', ')}</small>
                  <button className="mini" onClick={() => setModal({ kind: 'union', unionId: u.id })}>Modifier</button>
                  <button className="mini danger" onClick={() => remove((d) => L.removeUnion(d, u.id), 'Supprimer cette union ?')}>×</button>
                </div>
                <ul className="plain">
                  {u.children.map((c) => <li key={c}><Link id={c} /></li>)}
                  {!u.children.length && <li className="none">Pas d’enfant</li>}
                </ul>
              </div>
            );
          })}
          <div className="stack">
            <button className="add" onClick={() => setModal({ kind: 'partner', personId: person.id })}>Ajouter un·e conjoint·e</button>
            <button className="add" onClick={() => setModal({ kind: 'child', personId: person.id })}>Ajouter un enfant</button>
          </div>
        </aside>
      )}

      {modal && <ActionModal modal={modal} db={db} act={act} onClose={() => setModal(null)} />}
      {splash && <Splash ready={loaded} onDone={() => setSplash(false)} />}
    </div>
  );
}
