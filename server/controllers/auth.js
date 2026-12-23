import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { signToken } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { User } from '../models/index.js';
import { DEMO_EMAIL } from '../services/seed.js';

const name = z.string('Enter your name.').trim().min(1, 'Enter your name.').max(80, 'Use a name of 80 characters or fewer.');
const email = z.string('Enter your email.').trim().toLowerCase().pipe(z.email('Enter a valid email address.'));
// bcrypt ignores everything after 72 bytes
const password = z.string('Enter a password.').min(8, 'Use at least 8 characters.').refine((p) => Buffer.byteLength(p) <= 72, 'Use a shorter password.');

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, widgets: u.widgets, demo: u.email === DEMO_EMAIL });
const session = (u) => ({ token: signToken(u), user: publicUser(u) });
export const hash = (p) => bcrypt.hash(p, process.env.NODE_ENV === 'test' ? 4 : 12);
const dummyHash = bcrypt.hashSync('unused', 12);

export async function register(req, res) {
  const body = z.object({ name, email, password }).parse(req.body);
  try {
    const user = await User.create({ name: body.name, email: body.email, passwordHash: await hash(body.password) });
    res.status(201).json(session(user));
  } catch (e) {
    if (e.code === 11000) throw new HttpError(409, 'An account with this email already exists. Log in instead.');
    throw e;
  }
}

export async function login(req, res) {
  const body = z.object({ email, password: z.string('Enter your password.').min(1, 'Enter your password.') }).parse(req.body);
  const user = await User.findOne({ email: body.email }).select('+passwordHash');
  // Compare even when the email is unknown, so timing doesn't reveal who has an account.
  const ok = await bcrypt.compare(body.password, user?.passwordHash || dummyHash);
  if (!user || !ok) throw new HttpError(401, 'Email or password is incorrect.');
  res.json(session(user));
}

export const me = (req, res) => res.json({ user: publicUser(req.user) });

export async function updateMe(req, res) {
  const body = z.object({
    name: name.optional(),
    email: email.optional(),
    widgets: z.array(z.object({ id: z.string().max(30), visible: z.boolean() })).max(20).optional(),
  }).parse(req.body);
  if (body.email && req.user.email === DEMO_EMAIL && body.email !== DEMO_EMAIL) throw new HttpError(403, 'The demo email can’t be changed.');
  Object.assign(req.user, body);
  try {
    await req.user.save();
  } catch (e) {
    if (e.code === 11000) throw new HttpError(409, 'Another account already uses this email.');
    throw e;
  }
  res.json({ user: publicUser(req.user) });
}

export async function changePassword(req, res) {
  const body = z.object({ current: z.string('Enter your current password.'), password }).parse(req.body);
  if (req.user.email === DEMO_EMAIL) throw new HttpError(403, 'The demo password can’t be changed.');
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(body.current, user.passwordHash))) throw new HttpError(400, 'Your current password is incorrect.');
  user.passwordHash = await hash(body.password);
  user.tokenVersion += 1;
  await user.save();
  res.json(session(user));
}
