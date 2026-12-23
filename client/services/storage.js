// Storage can be blocked (private windows, embedded frames); fall back to memory.
const memory = new Map();
export const storage = {
  get(k) { try { return localStorage.getItem(k); } catch { return memory.get(k) ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { memory.set(k, v); } },
  remove(k) { try { localStorage.removeItem(k); } catch { memory.delete(k); } },
};
