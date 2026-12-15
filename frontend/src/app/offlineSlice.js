import { createSlice } from '@reduxjs/toolkit';
import { getOfflineQueue } from '../services/offlineSync.js';

const offlineSlice = createSlice({
  name: 'offline',
  initialState: {
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    pendingCount: typeof localStorage !== 'undefined' ? getOfflineQueue().length : 0,
    isSyncing: false,
  },
  reducers: {
    setOnlineStatus(state, action) {
      state.isOnline = Boolean(action.payload);
    },
    setPendingCount(state, action) {
      state.pendingCount = Number(action.payload) || 0;
    },
    setSyncing(state, action) {
      state.isSyncing = Boolean(action.payload);
    },
  },
});

export const { setOnlineStatus, setPendingCount, setSyncing } = offlineSlice.actions;
export default offlineSlice.reducer;
