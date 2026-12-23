import { createSlice } from '@reduxjs/toolkit';

function readStoredUser() {
  try {
    const raw = localStorage.getItem('pk_sms_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    // Corrupted value in storage must never white-screen the app
    return null;
  }
}

// The service worker caches API GET responses for offline use. Those caches belong to
// whoever was signed in, so they are wiped whenever the session changes (login/logout)
// to make sure one user's data is never shown to the next user on a shared computer.
function purgeApiCache() {
  try {
    if (typeof caches !== 'undefined') caches.keys().then((keys) => keys.filter((k) => k.includes('-api-')).forEach((k) => caches.delete(k)));
  } catch {
    /* ignore */
  }
}

const storedUser = readStoredUser();
const storedToken = localStorage.getItem('pk_sms_token');

function isTokenExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.exp * 1000 < Date.now();
  } catch {
    return true;
  }
}

if (storedToken && isTokenExpired(storedToken)) {
  localStorage.removeItem('pk_sms_token');
  localStorage.removeItem('pk_sms_user');
}

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    token: storedToken && storedUser && !isTokenExpired(storedToken) ? storedToken : null,
    user: storedToken && storedUser && !isTokenExpired(storedToken) ? storedUser : null,
  },
  reducers: {
    setSession(state, action) {
      state.token = action.payload.token;
      state.user = action.payload.user;
      localStorage.setItem('pk_sms_token', action.payload.token);
      localStorage.setItem('pk_sms_user', JSON.stringify(action.payload.user));
      purgeApiCache();
    },
    updateCurrentUser(state, action) {
      if (state.user) {
        state.user = { ...state.user, ...action.payload };
        localStorage.setItem('pk_sms_user', JSON.stringify(state.user));
      }
    },
    clearSession(state) {
      state.token = null;
      state.user = null;
      localStorage.removeItem('pk_sms_token');
      localStorage.removeItem('pk_sms_user');
      purgeApiCache();
    },
  },
});

export const { setSession, updateCurrentUser, clearSession } = authSlice.actions;
export default authSlice.reducer;
