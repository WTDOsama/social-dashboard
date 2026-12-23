import bcrypt from 'bcryptjs';
import { Account, Goal, User } from '../models/index.js';
import { addDays, today } from './dates.js';
import { syncAccount } from './sync.js';

export const DEMO_EMAIL = 'demo@example.com';
export const DEMO_PASSWORD = 'demo-dashboard';

export async function seedDemo() {
  if (await User.exists({ email: DEMO_EMAIL })) return;
  const user = await User.create({ name: 'Demo Studio', email: DEMO_EMAIL, passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10) });
  for (const platform of ['instagram', 'tiktok', 'youtube', 'x']) {
    const account = await Account.create({ user: user._id, platform, username: 'claystudio', source: 'sample' });
    await syncAccount(account, { quiet: true });
  }
  const followers = (await Account.find({ user: user._id })).reduce((n, a) => n + a.followers, 0);
  await Goal.create({
    user: user._id, metric: 'followers', startValue: followers - 700, target: Math.ceil((followers + 500) / 1000) * 1000,
    startDate: addDays(today(), -28), deadline: addDays(today(), 40),
  });
  console.log(`Demo login: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}
