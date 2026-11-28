import React from 'react';
import { faPerson, faPersonDress } from '@fortawesome/free-solid-svg-icons';
import { usePhotos } from './photos.js';

// Affiche une icône FontAwesome à partir de sa définition (sans composant externe)
export function Icon({ def, size = 14 }) {
  const [w, h, , , d] = def.icon;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} height={size} width={(size * w) / h} fill="currentColor" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function Avatar({ person, size = 44 }) {
  const photos = usePhotos([person.photo]);
  const src = person.photo ? photos.get(person.photo) : '';
  return (
    <span className={`avatar ${person.sex === 'F' ? 'f' : 'm'}`} style={{ width: size, height: size }}>
      {src ? <img src={src} alt="" /> : <Icon def={person.sex === 'F' ? faPersonDress : faPerson} size={size * 0.62} />}
    </span>
  );
}
