import { rateLimit } from 'express-rate-limit';
const make = (limit, minutes, message) => rateLimit({
  windowMs: minutes * 60000, limit, standardHeaders: 'draft-7', legacyHeaders: false, message: { message },
  skip: () => process.env.NODE_ENV === 'test',
});
export const apiLimit = make(600, 5, 'Too many requests. Wait a moment and try again.');
export const authLimit = make(20, 15, 'Too many attempts. Try again in 15 minutes.');
export const syncLimit = make(30, 5, 'Too many sync requests. Try again in a few minutes.');
