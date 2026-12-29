import { db } from '../firebase';
import {
  collection,
  doc,
  updateDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
} from 'firebase/firestore';

// What this player has already read is also kept in this browser. If the database
// refuses the update, the alert still stays read here instead of coming back as new.
const MAX_REMEMBERED = 200;
const readKey   = (uid) => `dsa-notif-read:${uid}`;
const readIds   = {};        // uid -> Set of notification ids
const listeners = new Set(); // every open bell, so all of them update together

function getReadIds(uid) {
  if (!readIds[uid]) {
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(readKey(uid))) || []; } catch (e) { /* storage is blocked */ }
    readIds[uid] = new Set(Array.isArray(saved) ? saved : []);
  }
  return readIds[uid];
}

function rememberRead(uid, ids) {
  const set = getReadIds(uid);
  ids.forEach((id) => set.add(id));
  try { localStorage.setItem(readKey(uid), JSON.stringify([...set].slice(-MAX_REMEMBERED))); } catch (e) { /* storage is blocked */ }
  listeners.forEach((l) => { if (l.uid === uid) l.emit(); });
}

export function subscribeToNotifications(uid, callback) {
  if (!uid) return () => {};

  const q = query(
    collection(db, 'users', uid, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(30)
  );

  let latest = null;
  const listener = {
    uid,
    emit: () => {
      if (!latest) return;
      const seen = getReadIds(uid);
      callback(latest.map((n) => (seen.has(n.id) ? { ...n, read: true } : n)));
    },
  };
  listeners.add(listener);

  const unsub = onSnapshot(q, (snap) => {
    // id goes last, so an "id" field saved inside the document can never replace the real one
    latest = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    listener.emit();
  }, (err) => console.error('[notifications] error:', err));

  return () => { listeners.delete(listener); unsub(); };
}

/**
 * Mark a single notification as read.
 */
export async function markAsRead(uid, notifId) {
  if (!uid || !notifId) return;
  rememberRead(uid, [notifId]);
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notifId), { read: true });
  } catch (err) {
    console.error('[markAsRead] error:', err);
  }
}

/**
 * Mark ALL unread notifications as read. Each one is saved on its own,
 * so one that fails does not undo the others.
 */
export async function markAllAsRead(uid, notifications) {
  if (!uid || !notifications?.length) return;
  const unread = notifications.filter((n) => !n.read);
  await Promise.all(unread.map((n) => markAsRead(uid, n.id)));
}
