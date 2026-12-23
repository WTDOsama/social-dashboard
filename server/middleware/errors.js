import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const notFound = (_req, _res, next) => next(new HttpError(404, 'Not found.'));

// Express recognises error handlers by their four arguments.
export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ message: err.issues[0].message, field: err.issues[0].path.join('.') });
  }
  if (err.name === 'CastError') return res.status(404).json({ message: 'Not found.' });
  const status = err.status || 500;
  if (status >= 500 && !err.status) console.error(err);
  res.status(status).json({ message: err.status ? err.message : 'Something went wrong on our side. Try again.' });
}
