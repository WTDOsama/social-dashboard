import { Account, Post, Snapshot } from '../models/index.js';
import { today } from './dates.js';
import { emit } from './events.js';
import { notify } from './notify.js';
import { providerFor } from './providers/index.js';

export const engagementOf = (p) => (p.followersAtPost ? ((p.likes + p.comments + p.shares) / p.followersAtPost) * 100 : 0);
const running = new Map();

/** Pulls the latest data for one account. Concurrent calls for the same account share one run. */
export function syncAccount(account, opts) {
  const id = String(account._id);
  if (!running.has(id)) running.set(id, run(account, opts).finally(() => running.delete(id)));
  return running.get(id);
}

async function run(account, { quiet = false } = {}) {
  const { user, _id, platform, username } = account;
  const label = `@${username}`;
  try {
    const last = await Snapshot.findOne({ account: _id }).sort('-date').lean();
    const before = account.lastSyncedAt ? await commentCount(_id) : null;
    const data = await providerFor(account).fetch({ platform, username, today: today(), last, since: account.lastSyncedAt });

    if (data.posts.length) {
      const known = new Map((await Post.find({ account: _id }, 'externalId followersAtPost').lean()).map((p) => [p.externalId, p.followersAtPost]));
      await Post.bulkWrite(data.posts.map((p) => {
        const post = { ...p, followersAtPost: known.get(p.externalId) || p.followersAtPost };
        return {
          updateOne: {
            filter: { account: _id, externalId: p.externalId },
            update: { $set: { ...post, user, platform, engagementRate: engagementOf(post) } },
            upsert: true,
          },
        };
      }));
    }
    if (data.snapshots.length) {
      await Snapshot.bulkWrite(data.snapshots.map((s) => ({
        updateOne: { filter: { account: _id, date: s.date }, update: { $set: { ...s, user } }, upsert: true },
      })));
    }

    const gained = account.lastSyncedAt && data.followers !== null ? data.followers - account.followers : 0;
    Object.assign(account, {
      username: data.username || username,
      displayName: data.displayName, followers: data.followers, following: data.following,
      status: 'ok', lastError: undefined, lastSyncedAt: new Date(),
    });
    await account.save();
    if (!quiet) {
      if (gained > 0) await notifyFollowers(account, gained);
      const newComments = before === null ? 0 : (await commentCount(_id)) - before;
      if (newComments > 0) await notifyComments(account, newComments);
    }
    emit(user, 'data');
    return account;
  } catch (err) {
    // A first sync that fails is reported to the caller, who discards the account.
    if (account.lastSyncedAt) {
      const wasOk = account.status === 'ok';
      await Account.updateOne({ _id }, { status: 'error', lastError: err.message });
      if (wasOk) await notify(user, { type: 'account', key: `account:${_id}:${today()}`, link: '/accounts', message: `${label} stopped syncing. ${err.message}` });
      emit(user, 'data');
    }
    throw err;
  }
}

const commentCount = async (account) =>
  (await Post.aggregate([{ $match: { account } }, { $group: { _id: null, n: { $sum: '$comments' } } }]))[0]?.n || 0;

const plural = (n, word) => `${n.toLocaleString('en')} new ${word}${n === 1 ? '' : 's'}`;
export const notifyFollowers = (a, count) => notify(a.user, {
  type: 'followers', key: `followers:${a._id}:${today()}`, count, link: '/', message: (n) => `${plural(n, 'follower')} today on @${a.username}`,
});
export const notifyComments = (a, count) => notify(a.user, {
  type: 'comments', key: `comments:${a._id}:${today()}`, count, link: '/posts', message: (n) => `${plural(n, 'comment')} today on @${a.username}`,
});

export async function syncAll() {
  for await (const account of Account.find()) {
    await syncAccount(account).catch((e) => console.warn(`sync ${account.platform}/${account.username}: ${e.message}`));
  }
}
