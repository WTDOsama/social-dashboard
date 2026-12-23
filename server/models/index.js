import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true });

export const PLATFORMS = ['instagram', 'tiktok', 'youtube', 'x', 'bluesky'];
export const POST_TYPES = ['image', 'video', 'carousel', 'text', 'link'];
export const PERIODS = ['daily', 'weekly', 'monthly', 'yearly'];

export const User = model('User', new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  // Raised on password change, which invalidates every older token.
  tokenVersion: { type: Number, default: 0 },
  widgets: { type: [{ _id: false, id: String, visible: Boolean }], default: [] },
}, { timestamps: true }));

export const Account = model('Account', new Schema({
  user: ref('User'),
  platform: { type: String, enum: PLATFORMS, required: true },
  username: { type: String, required: true },
  displayName: String,
  source: { type: String, enum: ['live', 'sample'], required: true },
  followers: { type: Number, default: 0 },
  following: { type: Number, default: 0 },
  status: { type: String, enum: ['ok', 'error'], default: 'ok' },
  lastError: String,
  lastSyncedAt: Date,
}, { timestamps: true }).index({ user: 1, platform: 1, username: 1 }, { unique: true }));

// One row per account per UTC day. Follower history can't be backfilled from
// most APIs, so it is recorded as we go.
export const Snapshot = model('Snapshot', new Schema({
  user: ref('User'),
  account: ref('Account'),
  date: { type: String, required: true }, // YYYY-MM-DD
  followers: Number,
  following: Number,
}).index({ account: 1, date: 1 }, { unique: true }).index({ user: 1, date: 1 }));

// Posts are the only source for likes, comments, reach and engagement, so every
// chart, table and report adds up to the same numbers.
export const Post = model('Post', new Schema({
  user: ref('User'),
  account: ref('Account'),
  platform: { type: String, enum: PLATFORMS, required: true },
  externalId: { type: String, required: true },
  type: { type: String, enum: POST_TYPES, required: true },
  caption: { type: String, default: '' },
  hashtags: [String],
  imageUrl: String,
  permalink: String,
  publishedAt: { type: Date, required: true },
  likes: { type: Number, default: 0 },
  comments: { type: Number, default: 0 },
  shares: { type: Number, default: 0 },
  views: { type: Number, default: null },
  // null when the platform's public API does not report it
  reach: { type: Number, default: null },
  impressions: { type: Number, default: null },
  followersAtPost: { type: Number, default: 0 },
  engagementRate: { type: Number, default: 0 }, // percent
}).index({ account: 1, externalId: 1 }, { unique: true }).index({ user: 1, publishedAt: -1 }));

export const Notification = model('Notification', new Schema({
  user: ref('User'),
  type: { type: String, enum: ['followers', 'comments', 'report', 'account'], required: true },
  message: { type: String, required: true },
  link: String,
  count: { type: Number, default: 0 },
  key: { type: String, required: true }, // merges repeats, e.g. one follower notice per account per day
  read: { type: Boolean, default: false },
}, { timestamps: true }).index({ user: 1, key: 1 }, { unique: true }).index({ user: 1, updatedAt: -1 }));

export const Report = model('Report', new Schema({
  user: ref('User'),
  period: { type: String, enum: PERIODS, required: true },
  platform: String,
  from: String,
  to: String,
  data: Schema.Types.Mixed,
}, { timestamps: true }).index({ user: 1, createdAt: -1 }));

export const Goal = model('Goal', new Schema({
  user: ref('User'),
  metric: { type: String, enum: ['followers', 'likes', 'comments', 'posts'], required: true },
  target: { type: Number, required: true },
  startValue: { type: Number, default: 0 },
  startDate: { type: String, required: true },
  deadline: { type: String, required: true },
}, { timestamps: true }));
