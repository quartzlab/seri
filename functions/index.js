// Seri bildirimleri (Firebase Cloud Functions, 1. nesil).
// tick: dakikada bir zamanı gelen hatırlatmalar. inbox: gelen kutusuna yazılınca anında bildirim.
// send.mjs yayın sırasında push/send.mjs'den kopyalanır (.github/workflows/deploy.yml).
import functions from 'firebase-functions/v1';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { main, inboxNow } from './send.mjs';

initializeApp();
const run = functions.region('europe-west1').runWith({ memory: '256MB', timeoutSeconds: 50, maxInstances: 1, serviceAccount: process.env.RUN_SA || undefined });

export const tick = run.pubsub.schedule('every 1 minutes').onRun(() => main(getFirestore()));

export const inbox = run.firestore.document('inbox/{uid}/items/{id}').onWrite(ch =>
  ch.after.exists ? inboxNow(getFirestore(), ch.params.uid, ch.after.data()) : null);
