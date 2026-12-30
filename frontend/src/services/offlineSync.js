const QUEUE_KEY = 'sms_offline_queue_v1';
const FAILED_KEY = 'sms_offline_failed_v1';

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

export function getFailedOfflineItems() {
  try {
    const raw = localStorage.getItem(FAILED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function recordFailedOfflineItems(items) {
  if (!items.length) return;
  try {
    const existing = getFailedOfflineItems();
    const combined = [...items, ...existing].slice(0, 50);
    localStorage.setItem(FAILED_KEY, JSON.stringify(combined));
  } catch {
    /* ignore storage quota errors */
  }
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
  if (!queue.length) return { syncedCount: 0, remainingCount: 0, failedCount: 0, failedItems: [] };

  const remaining = [];
  const failedItems = [];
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
      if (res.ok) {
        syncedCount++;
      } else if (res.status >= 400 && res.status < 500 && res.status !== 408) {
        let message = `Request rejected (${res.status}).`;
        try {
          const data = await res.json();
          if (data?.message) message = data.message;
        } catch {
          /* ignore non-JSON error bodies */
        }
        failedItems.push({ ...item, status: res.status, error: message, failedAt: new Date().toISOString() });
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  recordFailedOfflineItems(failedItems);
  saveOfflineQueue(remaining);
  return { syncedCount, remainingCount: remaining.length, failedCount: failedItems.length, failedItems };
}
