// Netlify Blobs stores used by the functions. Tests can replace them by setting
// globalThis.__nt365Store to a function (name) => store-like object.
import { getStore } from '@netlify/blobs';

export function store(name) {
  if (globalThis.__nt365Store) return globalThis.__nt365Store(name);
  return getStore({ name, consistency: 'strong' });
}

export const SYNC = 'nt365-sync';
export const SUBS = 'nt365-push-subscriptions';
export const CONFIG = 'nt365-config';
