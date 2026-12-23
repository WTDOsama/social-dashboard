import { Notification } from '../models/index.js';
import { emit } from './events.js';

/** Creates a notification, or adds to the existing one with the same key. */
export async function notify(user, { type, key, count = 0, link, message }) {
  const existing = await Notification.findOne({ user, key });
  const total = (existing?.count || 0) + count;
  await Notification.findOneAndUpdate(
    { user, key },
    { type, link, count: total, read: false, message: typeof message === 'function' ? message(total) : message },
    { upsert: true },
  );
  emit(user, 'notification');
}
