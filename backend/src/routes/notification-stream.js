const clients = new Map();
const refresh = "data: refresh\n\n";

export function signalNotifications(userIds) {
  for (const id of userIds) {
    for (const response of clients.get(String(id).toLowerCase()) ?? []) {
      response.write(refresh);
    }
  }
}

export function streamNotifications(req, res) {
  const user = String(req.auth.sub).toLowerCase();
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-store",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();

  const subscriptions = clients.get(user) ?? new Set();
  subscriptions.add(res);
  clients.set(user, subscriptions);
  const heartbeat = setInterval(() => res.write(": heartbeat\n\n"), 20_000);
  const lifetime = Math.min(7_200_000, Math.max(0, (req.auth.exp ?? 0) * 1000 - Date.now()));
  const expiry = setTimeout(() => res.end(), lifetime);

  res.once("close", () => {
    clearInterval(heartbeat);
    clearTimeout(expiry);
    subscriptions.delete(res);
    if (!subscriptions.size) clients.delete(user);
  });
  res.write(refresh);
}
