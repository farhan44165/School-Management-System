import { configureStore, isRejectedWithValue } from '@reduxjs/toolkit';
import { smsApi } from '../services/smsApi.js';
import authReducer from '../features/auth/authSlice.js';
import toastReducer, { pushToast } from '../components/ui/toastSlice.js';
import offlineReducer from './offlineSlice.js';

// Any failed save/update/delete anywhere in the app shows a clear error toast,
// so the user is never left wondering why a button "did nothing".
const SILENT_ENDPOINTS = new Set(['login']);
const errorToastMiddleware = (storeApi) => (next) => (action) => {
  if (isRejectedWithValue(action) && action.meta?.arg?.type === 'mutation') {
    const endpoint = action.meta.arg.endpointName;
    const err = action.payload;
    const needsPassword = Boolean(err?.data?.requiresPassword);
    if (!SILENT_ENDPOINTS.has(endpoint) && err?.status !== 401 && !needsPassword) {
      const message =
        err?.data?.message ||
        (err?.status === 'FETCH_ERROR'
          ? 'Cannot reach the server. Please make sure the backend is running.'
          : 'Something went wrong. Please try again.');
      storeApi.dispatch(pushToast({ type: 'error', message }));
    }
  }
  return next(action);
};

export const store = configureStore({
  reducer: {
    [smsApi.reducerPath]: smsApi.reducer,
    auth: authReducer,
    toast: toastReducer,
    offline: offlineReducer,
  },
  middleware: (getDefault) => getDefault().concat(smsApi.middleware, errorToastMiddleware),
});
