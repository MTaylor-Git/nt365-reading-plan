// Web Push helpers. VAPID keys are created on first use and kept in the config store,
// so no environment variables or manual key setup are needed.
import webpush from 'web-push';
import { createHash } from 'node:crypto';
import { store, CONFIG, SUBS } from './store.mjs';

export async function vapidKeys() {
  const cfg = store(CONFIG);
  let keys = await cfg.get('vapid', { type: 'json' });
  if (!keys) {
    keys = webpush.generateVAPIDKeys();
    await cfg.setJSON('vapid', keys);
  }
  return keys;
}

export function subscriptionKey(endpoint) {
  return createHash('sha256').update(String(endpoint)).digest('hex');
}

export async function getSubscription(endpoint) {
  return store(SUBS).get(subscriptionKey(endpoint), { type: 'json' });
}

// Sends one notification. Returns 'sent', 'gone' (subscription expired and was removed) or throws.
export async function sendPush(record, payload) {
  const send = globalThis.__nt365SendPush || (async (sub, body, opts) => webpush.sendNotification(sub, body, opts));
  const keys = await vapidKeys();
  // The VAPID subject identifies the sender to push services; the site's own URL is enough.
  const subject = process.env.URL || 'https://nt365.netlify.app';
  try {
    await send(record.subscription, JSON.stringify(payload), {
      vapidDetails: { subject, publicKey: keys.publicKey, privateKey: keys.privateKey },
      TTL: 6 * 60 * 60
    });
    return 'sent';
  } catch (err) {
    if (err && (err.statusCode === 404 || err.statusCode === 410)) {
      await store(SUBS).delete(subscriptionKey(record.subscription.endpoint));
      return 'gone';
    }
    throw err;
  }
}
