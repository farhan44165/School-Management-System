const QUEUE_KEY = 'sms_offline_queue_v1';

export function getOfflineQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}

export function enqueueOfflineMutation({ url, method, body }) {
  const queue = getOfflineQueue();
  const item = {
    id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    url,
    method: method || 'POST',
    body: body || null,
    createdAt: new Date().toISOString(),
  };
  queue.push(item);
  saveOfflineQueue(queue);
  return { item, count: queue.length };
}

export async function syncOfflineQueue(token) {
  const queue = getOfflineQueue();
  if (!queue.length) return { syncedCount: 0, remainingCount: 0 };

  const remaining = [];
  let syncedCount = 0;

  for (const item of queue) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api${item.url}`, {
        method: item.method,
        headers,
        body: item.body ? JSON.stringify(item.body) : undefined,
      });
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408)) {
        // Synced (or permanently rejected by validation/conflict), remove from queue
        if (res.ok) syncedCount++;
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  saveOfflineQueue(remaining);
  return { syncedCount, remainingCount: remaining.length };
}
