import { createSlice } from '@reduxjs/toolkit';

const toastSlice = createSlice({
  name: 'toast',
  initialState: { list: [] },
  reducers: {
    pushToast(state, action) {
      const type = action.payload.type || 'success';
      // Skip exact duplicates that are already on screen (e.g. global + local error toast)
      if (state.list.some((t) => t.type === type && t.message === action.payload.message)) return;
      state.list.push({ id: `toast_${Date.now()}_${Math.floor(Math.random() * 10000)}`, type, message: action.payload.message });
    },
    dismissToast(state, action) {
      state.list = state.list.filter((t) => t.id !== action.payload);
    },
  },
});

export const { pushToast, dismissToast } = toastSlice.actions;
export default toastSlice.reducer;
