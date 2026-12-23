import { z } from 'zod';
import { HttpError } from '../middleware/errors.js';
import { Account, PLATFORMS, Post, Snapshot } from '../models/index.js';
import { livePlatforms, providers } from '../services/providers/index.js';
import { emit } from '../services/events.js';
import { syncAccount } from '../services/sync.js';

const find = async (req) => {
  const account = await Account.findOne({ _id: req.params.id, user: req.user._id });
  if (!account) throw new HttpError(404, 'That account is no longer connected.');
  return account;
};

export async function list(req, res) {
  res.json({ accounts: await Account.find({ user: req.user._id }).sort('createdAt'), live: livePlatforms() });
}

export async function connect(req, res) {
  const body = z.object({ platform: z.enum(PLATFORMS, 'Choose a platform.'), username: z.string('Enter a username.').min(1, 'Enter a username.').max(253) }).parse(req.body);
  const provider = providers[body.platform];
  const username = provider.normalize(body.username);
  let account;
  try {
    account = await Account.create({ user: req.user._id, platform: body.platform, username, source: provider.source });
  } catch (e) {
    if (e.code === 11000) throw new HttpError(409, `@${username} is already connected.`);
    throw e;
  }
  try {
    await syncAccount(account, { quiet: true });
  } catch (e) {
    await remove(account);
    // A channel ID and its @handle can turn out to be the same channel.
    if (e.code === 11000) throw new HttpError(409, 'This channel is already connected.');
    throw e;
  }
  res.status(201).json({ account });
}

export async function sync(req, res) {
  res.json({ account: await syncAccount(await find(req)) });
}

const remove = (account) => Promise.all([Post, Snapshot].map((M) => M.deleteMany({ account: account._id })).concat(account.deleteOne()));

export async function disconnect(req, res) {
  await remove(await find(req));
  emit(req.user._id, 'data');
  res.status(204).end();
}
