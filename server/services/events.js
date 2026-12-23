// Live connections per user. In-memory: use Redis pub/sub if you run more than one instance.
const streams = new Map();

export function subscribe(userId, res) {
  const id = String(userId);
  if (!streams.has(id)) streams.set(id, new Set());
  streams.get(id).add(res);
  return () => {
    streams.get(id)?.delete(res);
    if (!streams.get(id)?.size) streams.delete(id);
  };
}
export function emit(userId, event, data = {}) {
  for (const res of streams.get(String(userId)) || []) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}
export const activeUsers = () => [...streams.keys()];
