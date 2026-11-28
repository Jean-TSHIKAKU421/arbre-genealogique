import { useEffect, useState } from 'react';

// Cache partagé : nom de fichier -> data URL ('' si introuvable)
const cache = new Map();
const listeners = new Set();

export function usePhotos(names) {
  const [, setV] = useState(0);

  useEffect(() => {
    const f = () => setV((v) => v + 1);
    listeners.add(f);
    return () => listeners.delete(f);
  }, []);

  const key = [...new Set(names.filter(Boolean))].sort().join('|');
  useEffect(() => {
    const todo = key ? key.split('|').filter((n) => !cache.has(n)) : [];
    if (!todo.length) return;
    todo.forEach((n) => cache.set(n, ''));
    Promise.all(todo.map(async (n) => cache.set(n, (await window.api?.getPhoto(n)) || ''))).then(() =>
      listeners.forEach((f) => f()));
  }, [key]);

  return cache;
}
