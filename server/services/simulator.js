import { Account, Post, Snapshot } from '../models/index.js';
import { today } from './dates.js';
import { activeUsers, emit } from './events.js';
import { engagementOf, notifyComments, notifyFollowers } from './sync.js';

/** Nudges sample accounts while someone is watching, so live updates can be seen working. */
export async function tick(users = activeUsers()) {
  for (const user of users) {
    const accounts = await Account.find({ user, source: 'sample' });
    if (!accounts.length) continue;
    const account = accounts[Math.floor(Math.random() * accounts.length)];
    const post = await Post.findOne({ account: account._id }).sort('-publishedAt').skip(Math.floor(Math.random() * 3));
    if (post) {
      const comments = Math.random() < 0.4 ? 1 + Math.floor(Math.random() * 2) : 0;
      post.likes += 1 + Math.floor(Math.random() * 6);
      post.comments += comments;
      post.engagementRate = engagementOf(post);
      await post.save();
      if (comments) await notifyComments(account, comments);
    }
    if (Math.random() < 0.5) {
      const updated = await Snapshot.findOneAndUpdate({ account: account._id, date: today() }, { $inc: { followers: 1 } });
      if (updated) {
        await Account.updateOne({ _id: account._id }, { $inc: { followers: 1 } });
        await notifyFollowers(account, 1);
      }
    }
    emit(user, 'data');
  }
}
