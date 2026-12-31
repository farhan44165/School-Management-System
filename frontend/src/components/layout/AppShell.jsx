import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import Sidebar from './Sidebar.jsx';
import TopBar from './TopBar.jsx';
import MobileBottomNav from './MobileBottomNav.jsx';
import Modal from '../ui/Modal.jsx';
import PasswordInput from '../ui/PasswordInput.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { clearSession } from '../../features/auth/authSlice.js';
import { pushToast } from '../ui/toastSlice.js';
import { smsApi, useChangePasswordMutation, useGetDashboardQuery, useGetSettingsQuery, useLogoutMutation } from '../../services/smsApi.js';

export default function AppShell() {
  const { user } = useAuth();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  const [logoutApi] = useLogoutMutation();
  const [changePassword, { isLoading }] = useChangePasswordMutation();
  const { data: settingsRes } = useGetSettingsQuery();
  // Defer dashboard fetch — only needed for the activity dropdown in the topbar,
  // not for the initial render. Skip until after the shell has mounted.
  const [dashReady, setDashReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDashReady(true), 1000); return () => clearTimeout(t); }, []);
  const { data: dashRes } = useGetDashboardQuery(undefined, { skip: !dashReady });

  const school = settingsRes?.data?.settings;

  useEffect(() => {
    if (school?.schoolName) {
      document.title = school.schoolName;
    }
  }, [school?.schoolName]);

  const handleLogout = async () => {
    try { await logoutApi().unwrap(); } catch {}
    dispatch(clearSession());
    dispatch(smsApi.util.resetApiState());
    navigate('/login');
  };

  const handlePwdSubmit = async (e) => {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      dispatch(pushToast({ type: 'error', message: 'New password and confirmation do not match.' }));
      return;
    }
    try {
      await changePassword({ currentPassword: pwdForm.currentPassword, newPassword: pwdForm.newPassword }).unwrap();
      dispatch(pushToast({ message: 'Password updated successfully.' }));
      setPwdOpen(false);
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Password update failed.' }));
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar user={user} school={school} open={sidebarOpen} onClose={() => setSidebarOpen(false)} onLogout={handleLogout} />
      <div className="lg:pl-64 print:pl-0 flex flex-col min-h-screen">
        <TopBar
          user={user}
          school={school}
          onMenuClick={() => setSidebarOpen(true)}
          recentActivities={dashRes?.data?.recentActivities || []}
          onPasswordClick={() => setPwdOpen(true)}
          onLogout={handleLogout}
        />
        <main className="flex-1 p-3 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:p-5 sm:pb-[calc(5rem+env(safe-area-inset-bottom))] lg:p-6 lg:pb-6 w-full max-w-[1600px] mx-auto overflow-x-clip">
          <div key={location.pathname} className="animate-fade-in">
            <Outlet />
          </div>
        </main>
        <MobileBottomNav user={user} />
      </div>

      <Modal open={pwdOpen} onClose={() => { setPwdOpen(false); setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); }} title="Change Password" maxWidth="max-w-md">
        <form onSubmit={handlePwdSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Current Password</label>
            <PasswordInput required placeholder="Enter current password" value={pwdForm.currentPassword} onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })} />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">New Password</label>
            <PasswordInput required minLength={6} placeholder="New Password (min 6 chars)" value={pwdForm.newPassword} onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })} />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Confirm New Password</label>
            <PasswordInput required minLength={6} placeholder="Re-enter new password" value={pwdForm.confirmPassword} onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })} />
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <button type="button" onClick={() => { setPwdOpen(false); setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); }} className="btn-secondary w-full sm:w-auto">Cancel</button>
            <button type="submit" disabled={isLoading} className="btn-primary w-full sm:w-auto">{isLoading ? 'Saving...' : 'Update'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
