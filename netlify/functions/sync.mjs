// POST /api/sync  { code?, state }  ->  { code, state }
// Without a code, creates a new sync code holding `state`. With a code, merges `state` into what is
// stored for it and returns the merged result (404 if the code does not exist).
import { store, SYNC } from '../lib/store.mjs';
import { CODE_RE, newCode, normalizeCode, validateState, mergeStates, json } from '../lib/state.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON.' }, 400); }
  const state = validateState(body && body.state);
  if (!state) return json({ error: 'Invalid progress data.' }, 400);
  const db = store(SYNC);

  if (!body.code) {
    let code;
    do { code = newCode(); } while (await db.get(code));
    await db.setJSON(code, state);
    return json({ code, state });
  }

  const code = normalizeCode(body.code);
  if (!CODE_RE.test(code)) return json({ error: 'That doesn’t look like a sync code.' }, 400);
  const stored = await db.get(code, { type: 'json' });
  if (!stored) return json({ error: 'Sync code not found.' }, 404);
  const merged = mergeStates(validateState(stored) || { g: [], o: [], ts: {} }, state);
  await db.setJSON(code, merged);
  return json({ code, state: merged });
};

export const config = { path: '/api/sync' };
