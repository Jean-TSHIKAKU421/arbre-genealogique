import React, { createContext, useContext, useState } from 'react';
import { faCamera } from '@fortawesome/free-solid-svg-icons';
import * as L from './logic.js';
import { Avatar, Icon } from './Avatar.jsx';

const TribesCtx = createContext([]);

const blank = (extra = {}) => ({
  firstName: '', lastName: '', sex: 'M', birth: '', birthPlace: '', death: '', tribe: '', photo: '', notes: '', ...extra,
});
const newSlot = (extra) => ({ mode: 'new', id: '', data: blank(extra) });
const slotValue = (s) => (s.mode === 'existing' ? { id: s.id } : { data: s.data });
const opposite = (s) => (s === 'M' ? 'F' : 'M');
const byName = (a, b) => L.fullName(a).localeCompare(L.fullName(b), 'fr');

function Modal({ title, onClose, children }) {
  const tribes = useContext(TribesCtx);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={title}>
        <h2>{title}</h2>
        <datalist id="tribes">{tribes.map((t) => <option key={t} value={t} />)}</datalist>
        {children}
      </div>
    </div>
  );
}

function Form({ title, onClose, onSubmit, children, submitLabel = 'Enregistrer' }) {
  const [err, setErr] = useState('');
  return (
    <Modal title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const r = onSubmit();
          if (r) setErr(r);
        }}
      >
        {children}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="actions">
          <button type="button" className="ghost" onClick={onClose}>Annuler</button>
          <button className="primary">{submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

function PhotoField({ data, onChange }) {
  const pick = async () => {
    const name = await window.api?.pickPhoto();
    if (name) onChange({ ...data, photo: name });
  };
  return (
    <div className="photo-field wide">
      <Avatar person={data} size={56} />
      <div className="photo-btns">
        <button type="button" className="ghost" onClick={pick} disabled={!window.api}>
          <Icon def={faCamera} /> {data.photo ? 'Changer la photo' : 'Choisir une photo'}
        </button>
        {data.photo && (
          <button type="button" className="ghost" onClick={() => onChange({ ...data, photo: '' })}>Retirer</button>
        )}
      </div>
    </div>
  );
}

function PersonFields({ data, onChange, lockSex, inherited }) {
  const set = (k) => (e) => onChange({ ...data, [k]: e.target.value });
  return (
    <div className="fields">
      <PhotoField data={data} onChange={onChange} />
      <label>Prénom<input value={data.firstName} onChange={set('firstName')} /></label>
      <label>Nom<input value={data.lastName} onChange={set('lastName')} /></label>
      <label>Sexe
        <select value={data.sex} onChange={set('sex')} disabled={lockSex}>
          <option value="M">Homme</option>
          <option value="F">Femme</option>
        </select>
      </label>
      <label>Naissance<input value={data.birth} onChange={set('birth')} placeholder="AAAA ou AAAA-MM-JJ" /></label>
      <label>Lieu de naissance<input value={data.birthPlace} onChange={set('birthPlace')} /></label>
      <label>Décès<input value={data.death} onChange={set('death')} placeholder="AAAA ou AAAA-MM-JJ" /></label>
      <label className="wide">Tribu
        <input
          list="tribes"
          value={inherited || data.tribe || ''}
          onChange={set('tribe')}
          disabled={!!inherited}
          placeholder="Ex. Luba"
          title={inherited ? 'Héritée de ses parents (celle du père prime)' : ''}
        />
        {inherited && <span className="note">Héritée de ses parents : celle du père prime, puis celle de la mère.</span>}
      </label>
      <label className="wide">Notes<textarea rows="2" value={data.notes} onChange={set('notes')} /></label>
    </div>
  );
}

// Choisir une nouvelle personne ou une personne déjà présente dans l'arbre
function Slot({ title, slot, onChange, db, sex, filter }) {
  const cands = Object.values(db.persons)
    .filter((p) => (!sex || p.sex === sex) && (!filter || filter(p)))
    .sort(byName);
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="seg">
        <button type="button" className={slot.mode === 'new' ? 'on' : ''} onClick={() => onChange({ ...slot, mode: 'new' })}>
          Nouvelle personne
        </button>
        <button
          type="button"
          className={slot.mode === 'existing' ? 'on' : ''}
          disabled={!cands.length}
          onClick={() => onChange({ ...slot, mode: 'existing' })}
        >
          Déjà dans l’arbre
        </button>
      </div>
      {slot.mode === 'new' ? (
        <PersonFields
          data={sex ? { ...slot.data, sex } : slot.data}
          onChange={(data) => onChange({ ...slot, data })}
          lockSex={!!sex}
        />
      ) : (
        <select value={slot.id} onChange={(e) => onChange({ ...slot, id: e.target.value })}>
          <option value="">Choisir une personne…</option>
          {cands.map((p) => (
            <option key={p.id} value={p.id}>{L.fullName(p)} {L.lifeSpan(p)}</option>
          ))}
        </select>
      )}
    </fieldset>
  );
}

function UnionMeta({ meta, onChange }) {
  return (
    <div className="fields">
      <label>Statut
        <select value={meta.status} onChange={(e) => onChange({ ...meta, status: e.target.value })}>
          {Object.entries(L.STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Date de l’union<input value={meta.date} onChange={(e) => onChange({ ...meta, date: e.target.value })} placeholder="AAAA" /></label>
    </div>
  );
}

/* ---------- Formulaires par action ---------- */
function ParentsForm({ db, person, act, onClose }) {
  const [fa, setFa] = useState(newSlot({ sex: 'M', lastName: person.lastName }));
  const [mo, setMo] = useState(newSlot({ sex: 'F' }));
  const [meta, setMeta] = useState({ status: 'married', date: '' });
  const f = (p) => p.id !== person.id;
  return (
    <Form title={`Parents de ${L.fullName(person)}`} onClose={onClose}
      onSubmit={() => act((d) => L.addParents(d, person.id, slotValue(fa), slotValue(mo), meta))}>
      <Slot title="Père" slot={fa} onChange={setFa} db={db} sex="M" filter={f} />
      <Slot title="Mère" slot={mo} onChange={setMo} db={db} sex="F" filter={f} />
      <UnionMeta meta={meta} onChange={setMeta} />
    </Form>
  );
}

function SiblingForm({ db, person, act, onClose }) {
  const [s, setS] = useState(newSlot({ lastName: person.lastName }));
  return (
    <Form title={`Frère ou sœur de ${L.fullName(person)}`} onClose={onClose}
      onSubmit={() => act((d) => L.addSibling(d, person.id, slotValue(s)))}>
      <Slot title="Frère ou sœur" slot={s} onChange={setS} db={db} filter={(p) => !p.parentUnion && p.id !== person.id} />
    </Form>
  );
}

function PartnerForm({ db, person, act, onClose }) {
  const sex = opposite(person.sex);
  const [s, setS] = useState(newSlot({ sex }));
  const [meta, setMeta] = useState({ status: 'married', date: '' });
  const already = new Set(L.unionsOf(db, person.id).map((u) => (u.fatherId === person.id ? u.motherId : u.fatherId)));
  return (
    <Form title={`Conjoint·e de ${L.fullName(person)}`} onClose={onClose}
      onSubmit={() => act((d) => L.addPartner(d, person.id, slotValue(s), meta))}>
      <Slot title={sex === 'F' ? 'Épouse / compagne' : 'Époux / compagnon'} slot={s} onChange={setS} db={db} sex={sex}
        filter={(p) => p.id !== person.id && !already.has(p.id)} />
      <UnionMeta meta={meta} onChange={setMeta} />
    </Form>
  );
}

function ChildForm({ db, person, act, onClose }) {
  const unions = L.unionsOf(db, person.id);
  const [unionId, setUnionId] = useState(unions[0]?.id || 'new');
  const [partner, setPartner] = useState(newSlot({ sex: opposite(person.sex) }));
  const [meta, setMeta] = useState({ status: 'married', date: '' });
  const [child, setChild] = useState(newSlot({ lastName: person.sex === 'M' ? person.lastName : '' }));
  const partnerOf = (u) => db.persons[u.fatherId === person.id ? u.motherId : u.fatherId];
  return (
    <Form title={`Enfant de ${L.fullName(person)}`} onClose={onClose}
      onSubmit={() =>
        act((d) =>
          L.addChild(d, person.id,
            unionId === 'new' ? { partner: slotValue(partner), meta } : { unionId },
            slotValue(child)))
      }>
      <label className="block">Avec qui (un enfant a toujours un père et une mère)
        <select value={unionId} onChange={(e) => setUnionId(e.target.value)}>
          {unions.map((u) => <option key={u.id} value={u.id}>{L.fullName(partnerOf(u))}{u.date ? ` (${L.yr(u.date)})` : ''}</option>)}
          <option value="new">Un·e nouveau·elle conjoint·e…</option>
        </select>
      </label>
      {unionId === 'new' && (
        <>
          <Slot title="Autre parent" slot={partner} onChange={setPartner} db={db} sex={opposite(person.sex)} filter={(p) => p.id !== person.id} />
          <UnionMeta meta={meta} onChange={setMeta} />
        </>
      )}
      <Slot title="Enfant" slot={child} onChange={setChild} db={db} filter={(p) => !p.parentUnion && p.id !== person.id} />
    </Form>
  );
}

function EditForm({ db, person, act, onClose }) {
  const [data, setData] = useState({ ...person });
  const inherited = L.tribeInfo(db, person.id).inherited;
  return (
    <Form title={`Modifier ${L.fullName(person)}`} onClose={onClose} onSubmit={() => act((d) => L.updatePerson(d, person.id, data))}>
      <PersonFields data={data} onChange={setData} inherited={inherited} />
    </Form>
  );
}

function RootForm({ act, onClose }) {
  const [data, setData] = useState(blank());
  return (
    <Form title="Nouvelle personne" onClose={onClose} submitLabel="Créer" onSubmit={() => act((d) => L.addPerson(d, data))}>
      <PersonFields data={data} onChange={setData} />
    </Form>
  );
}

function UnionForm({ db, unionId, act, onClose }) {
  const u = db.unions[unionId];
  const [meta, setMeta] = useState({ status: u.status, date: u.date });
  return (
    <Form title={`Union ${L.fullName(db.persons[u.fatherId])} et ${L.fullName(db.persons[u.motherId])}`} onClose={onClose}
      onSubmit={() => act((d) => L.updateUnion(d, unionId, meta))}>
      <UnionMeta meta={meta} onChange={setMeta} />
    </Form>
  );
}

function ModalSwitch({ modal, db, act, onClose }) {
  const person = modal.personId ? db.persons[modal.personId] : null;
  const p = { db, person, act, onClose };
  switch (modal.kind) {
    case 'root': return <RootForm act={act} onClose={onClose} />;
    case 'parents': return <ParentsForm {...p} />;
    case 'sibling': return <SiblingForm {...p} />;
    case 'partner': return <PartnerForm {...p} />;
    case 'child': return <ChildForm {...p} />;
    case 'edit': return <EditForm {...p} />;
    case 'union': return <UnionForm db={db} unionId={modal.unionId} act={act} onClose={onClose} />;
    default: return null;
  }
}

export default function ActionModal(props) {
  return (
    <TribesCtx.Provider value={L.allTribes(props.db)}>
      <ModalSwitch {...props} />
    </TribesCtx.Provider>
  );
}
