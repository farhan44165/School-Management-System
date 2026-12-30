import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { store } from './app/store.js';
import { setOnlineStatus, setPendingCount, setSyncing } from './app/offlineSlice.js';
import { syncOfflineQueue } from './services/offlineSync.js';
import { smsApi } from './services/smsApi.js';
import { pushToast } from './components/ui/toastSlice.js';
import App from './App.jsx';
import './styles/main.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// API errors are already surfaced as toasts; don't let them pollute the console as "Uncaught (in promise)".
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  if (r && typeof r === 'object' && ('status' in r || 'data' in r)) e.preventDefault();
});

async function runAutoSync() {
  const token = store.getState().auth.token;
  const pending = store.getState().offline.pendingCount;
  if (!navigator.onLine || !pending) return;

  store.dispatch(setSyncing(true));
  const { syncedCount, remainingCount, failedCount, failedItems } = await syncOfflineQueue(token);
  store.dispatch(setPendingCount(remainingCount));
  store.dispatch(setSyncing(false));

  if (syncedCount > 0) {
    store.dispatch(smsApi.util.invalidateTags([
      'Dashboard', 'Students', 'Academics', 'Attendance', 'Fees', 'Finance', 'Staff', 'Exams', 'Timetable', 'Events', 'Users', 'Settings', 'Records', 'Communication',
    ]));
    store.dispatch(pushToast({ message: `Back online! Synced ${syncedCount} offline change(s) to server.` }));
  }
  if (failedCount > 0) {
    const firstErr = failedItems[0]?.error ? ` ${failedItems[0].error}` : '';
    store.dispatch(pushToast({ type: 'error', message: `${failedCount} offline change(s) could not be synced.${firstErr}` }));
  }
}

async function checkConnection() {
  if (!navigator.onLine) {
    store.dispatch(setOnlineStatus(false));
    return false;
  }

  try {
    const response = await fetch('/api/health', { cache: 'no-store' });
    if (!response.ok) throw new Error('Health check failed.');
    const health = await response.json();
    const connected = health.success === true &&
      health.services?.database === true &&
      health.services?.storage === true;
    store.dispatch(setOnlineStatus(connected));
    return connected;
  } catch {
    store.dispatch(setOnlineStatus(false));
    return false;
  }
}

window.addEventListener('online', async () => {
  if (await checkConnection()) runAutoSync();
});

window.addEventListener('offline', () => {
  store.dispatch(setOnlineStatus(false));
  store.dispatch(pushToast({ type: 'error', message: 'You are offline. Changes will be saved locally and synced when reconnected.' }));
});

// Sync browser tab title & iOS Home Screen app title with the school name from Settings.
async function syncSchoolBranding() {
  try {
    const res = await fetch('/api/school-info', { cache: 'no-store' });
    if (!res.ok) return;
    const json = await res.json();
    const schoolName = (json?.data?.schoolName || '').trim();
    if (!schoolName) return;
    document.title = schoolName;
    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) appleTitle.setAttribute('content', schoolName);
  } catch {
    /* keep default title offline */
  }
}

// Defer first connectivity check until after initial paint so it doesn't compete with startup rendering
window.addEventListener('load', () => {
  syncSchoolBranding();
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(() => checkConnection(), { timeout: 2000 });
  } else {
    setTimeout(checkConnection, 1200);
  }
});
window.setInterval(checkConnection, 60_000);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </React.StrictMode>
);
