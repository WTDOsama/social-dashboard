export const DAY = 86400000;
export const iso = (d) => new Date(d).toISOString().slice(0, 10);
export const today = () => iso(Date.now());
export const addDays = (date, n) => iso(Date.parse(date) + n * DAY);
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const startOf = (date) => new Date(`${date}T00:00:00.000Z`);
export const endOf = (date) => new Date(`${date}T23:59:59.999Z`);
