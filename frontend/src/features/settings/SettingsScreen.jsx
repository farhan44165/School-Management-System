import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Camera, Download, Edit, KeyRound, RotateCcw, Search, Trash2, Upload, UserPlus, X } from 'lucide-react';
import {
  smsApi,
  useGetSettingsQuery, useUpdateSettingsMutation, useGetUsersQuery, useCreateUserMutation,
  useUpdateUserMutation, useToggleUserStatusMutation, useResetUserPasswordMutation, useDeleteUserMutation,
  useGetAuditLogsQuery, useGetBackupsQuery, useCreateBackupMutation, useRestoreBackupMutation,
  useResetDemoDataMutation,
  useUploadFileMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { updateCurrentUser } from '../auth/authSlice.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import PasswordInput from '../../components/ui/PasswordInput.jsx';
import { compressImageFile, formatPakPhoneInput, ROLE_NAMES } from '../../utils/pkHelpers.js';

export default function SettingsScreen() {
  const dispatch = useDispatch();
  const { user, token, isAdmin, isPrincipalOrAdmin } = useAuth();
  const [tab, setTab] = useState('school');
  const [form, setForm] = useState(null);
  const [uModal, setUModal] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [pwdUser, setPwdUser] = useState(null);
  const [newPwd, setNewPwd] = useState('');
  const [delUser, setDelUser] = useState(null);
  const [delReason, setDelReason] = useState('');
  const [uForm, setUForm] = useState({ name: '', email: '', phone: '', role: ROLE_NAMES.STAFF, password: '' });
  const [resetTxt, setResetTxt] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('');

  const { data: setRes } = useGetSettingsQuery();
  const { data: usrRes } = useGetUsersQuery();
  const { data: logRes } = useGetAuditLogsQuery();
  const { data: bkpRes } = useGetBackupsQuery(undefined, { skip: !isAdmin });

  const [updateSettings, { isLoading: savingSettings }] = useUpdateSettingsMutation();
  const [createUser] = useCreateUserMutation();
  const [updateUser] = useUpdateUserMutation();
  const [toggleStatus] = useToggleUserStatusMutation();
  const [resetUserPassword] = useResetUserPasswordMutation();
  const [deleteUser, { isLoading: deletingUser }] = useDeleteUserMutation();
  const [createBackup] = useCreateBackupMutation();
  const [restoreBackup] = useRestoreBackupMutation();
  const [resetDemo, { isLoading: resettingDemo }] = useResetDemoDataMutation();
  const [uploadFile, { isLoading: uploadingLogo }] = useUploadFileMutation();

  useEffect(() => {
    if (setRes?.data?.settings) setForm(setRes.data.settings);
  }, [setRes]);

  const exportJson = async () => {
    try {
      const res = await fetch('/api/settings/backups/export-current', { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error('Failed to export backup.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'school-data-backup.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.message || 'Backup download failed.' }));
    }
  };

  return (
    <div>
      {/* ── Mobile header ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-2 mb-3 sm:hidden">
        <div>
          <h2 className="text-base font-bold text-slate-900">Settings</h2>
          <p className="text-[11px] text-slate-500">School profile, users &amp; administration</p>
        </div>
      </div>
      {/* ── Desktop header ────────────────────────────────────────── */}
      <div className="hidden sm:block">
        <PageHeader title="Settings & Administration" subtitle="School profile, user & role management, audit logs & JSON backup/restore" />
      </div>

      {/* ── Tabs — hidden scrollbar ────────────────────────────────── */}
      <div className="mb-5 overflow-x-auto" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
        <div className="inline-flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 w-max">
          {[
            { id: 'school', label: 'School Profile' },
            { id: 'users',  label: 'Users & Roles' },
            { id: 'audit',  label: 'Audit Logs' },
            ...(isAdmin ? [{ id: 'backup', label: 'Backup & Restore' }] : []),
          ].map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${tab === t.id ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{t.label}</button>
          ))}
        </div>
      </div>

      {tab === 'school' && form && (
        <form onSubmit={async (e) => { e.preventDefault(); try { await updateSettings(form).unwrap(); dispatch(pushToast({ message: 'School settings updated everywhere!' })); } catch {} }} className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-5 text-xs">
          <div className="flex flex-wrap items-center gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0 shadow-sm">
              {form.logoUrl ? (
                <img src={form.logoUrl} alt="School Logo" className="w-full h-full object-cover" />
              ) : (
                <Camera className="w-6 h-6 text-slate-400" />
              )}
            </div>
            <div className="flex-1 min-w-[200px]">
              <div className="font-semibold text-slate-800 text-sm">School Crest / Logo</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Shown in sidebar, login screen, and printable ID cards &amp; certificates.</div>
              {isPrincipalOrAdmin && (
                <div className="flex items-center gap-2.5 mt-2">
                  <label className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors">
                    <Upload className="w-3.5 h-3.5" /> {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingLogo}
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        try {
                          const prepared = await compressImageFile(f, 512);
                          const res = await uploadFile({ file: prepared, category: 'school', prefix: 'logo' }).unwrap();
                          setForm((p) => ({ ...p, logoUrl: res.data.url }));
                        } catch {}
                      }}
                    />
                  </label>
                  {form.logoUrl && (
                    <button type="button" onClick={() => setForm((p) => ({ ...p, logoUrl: '' }))} className="text-rose-600 hover:underline font-semibold">
                      Remove Logo
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div><label className="block text-[11px] text-slate-500 mb-1">School Name</label><input type="text" disabled={!isPrincipalOrAdmin} value={form.schoolName || ''} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
            <div><label className="block text-[11px] text-slate-500 mb-1">Registration No</label><input type="text" disabled={!isPrincipalOrAdmin} value={form.registrationNo || ''} onChange={(e) => setForm({ ...form, registrationNo: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
            <div><label className="block text-[11px] text-slate-500 mb-1">Phone</label><input type="text" disabled={!isPrincipalOrAdmin} value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
            <div><label className="block text-[11px] text-slate-500 mb-1">Email</label><input type="email" disabled={!isPrincipalOrAdmin} value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
            <div><label className="block text-[11px] text-slate-500 mb-1">City</label><input type="text" disabled={!isPrincipalOrAdmin} value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
            <div><label className="block text-[11px] text-slate-500 mb-1">Tagline</label><input type="text" disabled={!isPrincipalOrAdmin} value={form.tagline || ''} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
            <div className="sm:col-span-3"><label className="block text-[11px] text-slate-500 mb-1">Full Address</label><input type="text" disabled={!isPrincipalOrAdmin} value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
          </div>
          {isPrincipalOrAdmin && <div className="flex justify-end"><button type="submit" disabled={savingSettings} className="px-5 py-2 bg-primary-600 text-white font-semibold rounded-lg">{savingSettings ? 'Saving...' : 'Save Settings'}</button></div>}
        </form>
      )}

      {tab === 'users' && (() => {
        const filteredUsers = (usrRes?.data || []).filter((u) => {
          if (userRoleFilter && u.role !== userRoleFilter) return false;
          if (userStatusFilter && u.status !== userStatusFilter) return false;
          if (userSearch.trim()) {
            const q = userSearch.toLowerCase().trim();
            return (
              (u.name || '').toLowerCase().includes(q) ||
              (u.email || '').toLowerCase().includes(q) ||
              (u.phone || '').toLowerCase().includes(q) ||
              (u.role || '').toLowerCase().includes(q)
            );
          }
          return true;
        });
        return (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name, email, phone..."
                  className="w-full pl-8 pr-7 py-2 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 text-xs"
                />
                {userSearch && (
                  <button type="button" onClick={() => setUserSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {isPrincipalOrAdmin && (
                <button onClick={() => { setUForm({ name: '', email: '', phone: '', role: ROLE_NAMES.STAFF, password: '' }); setUModal(true); }} className="shrink-0 px-3 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg inline-flex items-center gap-1 text-xs">
                  <UserPlus className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Create User</span><span className="sm:hidden">New</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)} className="px-2 py-2 border border-slate-200 rounded-lg bg-white text-xs">
                <option value="">All Roles</option>
                {Object.values(ROLE_NAMES).map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <select value={userStatusFilter} onChange={(e) => setUserStatusFilter(e.target.value)} className="px-2 py-2 border border-slate-200 rounded-lg bg-white text-xs">
                <option value="">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          {/* Mobile cards — users */}
          <div className="sm:hidden bg-white border border-slate-200 rounded-xl shadow-sm divide-y divide-slate-100 overflow-visible">
            {filteredUsers.map((u) => (
              <div key={u.id} className="px-3 py-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-sm flex items-center justify-center shrink-0">
                  {(u.name || '?').charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-slate-900 text-[13px] truncate">{u.name}</div>
                  <div className="text-[11px] text-slate-500 truncate">{u.email}</div>
                  <div className="text-[11px] font-semibold mt-0.5" style={{ color: u.role === 'School Admin' ? '#11999D' : u.role === 'Principal' ? '#7c3aed' : u.role === 'Teacher' ? '#059669' : u.role === 'Office Staff' ? '#d97706' : '#64748b' }}>{u.role}</div>
                </div>
                <div className="shrink-0 flex flex-col items-end gap-1">
                  <Badge label={u.status} />
                  {isPrincipalOrAdmin && (isAdmin || u.role !== ROLE_NAMES.ADMIN) && (
                    <div className="flex items-center gap-0.5">
                      <button onClick={() => setEditUser({ ...u })} className="p-1.5 rounded hover:bg-primary-50 text-primary-700"><Edit className="w-3.5 h-3.5" /></button>
                      <button onClick={() => { setPwdUser(u); setNewPwd(''); }} className="p-1.5 rounded hover:bg-slate-100 text-slate-600"><KeyRound className="w-3.5 h-3.5" /></button>
                      {u.id !== user.id && isAdmin && (
                        <button onClick={() => { setDelUser(u); setDelReason(''); }} className="p-1.5 rounded hover:bg-rose-50 text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {filteredUsers.length === 0 && <div className="py-8 text-center text-slate-400 text-xs">No users match your search.</div>}
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block bg-white border rounded-xl shadow-sm overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead><tr className="bg-slate-50 border-b text-[11px] text-slate-500 uppercase"><th className="py-3 px-4">Name</th><th className="py-3 px-4">Email</th><th className="py-3 px-4">Phone</th><th className="py-3 px-4">Role</th><th className="py-3 px-4">Status</th>{isPrincipalOrAdmin && <th className="py-3 px-4 text-right">Actions</th>}</tr></thead>
              <tbody className="divide-y">
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4 font-semibold">{u.name}</td>
                    <td className="py-3 px-4">{u.email}</td>
                    <td className="py-3 px-4 font-mono">{u.phone || '-'}</td>
                    <td className="py-3 px-4 font-medium">{u.role}</td>
                    <td className="py-3 px-4"><Badge label={u.status} /></td>
                    {isPrincipalOrAdmin && (isAdmin || u.role !== ROLE_NAMES.ADMIN) && (
                      <td className="py-3 px-4 text-right space-x-2">
                        <button onClick={() => setEditUser({ ...u })} className="p-1 text-primary-700 hover:bg-emerald-50 rounded" title="Edit User & Role"><Edit className="w-4 h-4 inline" /></button>
                        <button onClick={() => { setPwdUser(u); setNewPwd(''); }} className="p-1 text-slate-600 hover:bg-slate-100 rounded" title="Reset Password"><KeyRound className="w-4 h-4 inline" /></button>
                        {u.id !== user.id && (
                          <>
                            <button onClick={() => toggleStatus({ id: u.id, status: u.status === 'Active' ? 'Inactive' : 'Active' })} className="text-xs font-semibold text-amber-700 hover:underline">
                              {u.status === 'Active' ? 'Deactivate' : 'Activate'}
                            </button>
                            {isAdmin && (
                              <button onClick={() => { setDelUser(u); setDelReason(''); }} className="p-1 text-rose-600 hover:bg-rose-50 rounded" title="Delete User"><Trash2 className="w-4 h-4 inline" /></button>
                            )}
                          </>
                        )}
                      </td>
                    )}
                    {isPrincipalOrAdmin && !isAdmin && u.role === ROLE_NAMES.ADMIN && (
                      <td className="py-3 px-4 text-right text-[11px] text-slate-400">Protected</td>
                    )}
                  </tr>
                ))}
                {filteredUsers.length === 0 && (
                  <tr><td colSpan={isPrincipalOrAdmin ? 6 : 5} className="py-8 text-center text-slate-400">No users match your search or filter criteria.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        );
      })()}

      {tab === 'audit' && (() => {
        const allLogs = logRes?.data || [];
        const uniqueActions = Array.from(new Set(allLogs.map((l) => l.action).filter(Boolean))).sort();
        const filteredLogs = allLogs.filter((l) => {
          if (auditActionFilter && l.action !== auditActionFilter) return false;
          if (auditSearch.trim()) {
            const q = auditSearch.toLowerCase().trim();
            return (
              (l.userName || '').toLowerCase().includes(q) ||
              (l.action || '').toLowerCase().includes(q) ||
              (l.details || '').toLowerCase().includes(q)
            );
          }
          return true;
        });
        return (
        <div className="space-y-3 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-2.5 shadow-sm">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="text" value={auditSearch} onChange={(e) => setAuditSearch(e.target.value)} placeholder="Search user, action, or details..." className="w-full pl-8 pr-7 py-2 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 text-xs" />
              {auditSearch && <button type="button" onClick={() => setAuditSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"><X className="w-3.5 h-3.5" /></button>}
            </div>
            <select value={auditActionFilter} onChange={(e) => setAuditActionFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs">
              <option value="">All Actions</option>
              {uniqueActions.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>

          {/* Mobile cards */}
          <div className="sm:hidden bg-white border border-slate-200 rounded-xl shadow-sm divide-y divide-slate-100">
            {filteredLogs.map((l) => (
              <div key={l.id} className="p-3 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[10.5px] font-semibold text-slate-700">{l.action}</span>
                  <span className="text-[10px] text-slate-400 shrink-0 font-mono">{l.timestamp}</span>
                </div>
                <div className="text-[11px] text-slate-800">{l.details}</div>
                <div className="text-[10px] text-slate-500">{l.userName} · {l.role}</div>
              </div>
            ))}
            {filteredLogs.length === 0 && <div className="py-8 text-center text-slate-400 text-xs">No audit logs match your search.</div>}
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block bg-white border rounded-xl shadow-sm overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead><tr className="bg-slate-50 border-b text-[11px] text-slate-500 uppercase whitespace-nowrap"><th className="py-2.5 px-4">Time</th><th className="py-2.5 px-4">User</th><th className="py-2.5 px-4">Action</th><th className="py-2.5 px-4">Details</th></tr></thead>
              <tbody className="divide-y">
                {filteredLogs.map((l) => (
                  <tr key={l.id}><td className="py-2 px-4 font-mono text-[11px] whitespace-nowrap">{l.timestamp}</td><td className="py-2 px-4">{l.userName}</td><td className="py-2 px-4 font-mono font-semibold whitespace-nowrap">{l.action}</td><td className="py-2 px-4">{l.details}</td></tr>
                ))}
                {filteredLogs.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-slate-400">No audit logs match your search.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        );
      })()}

      {tab === 'backup' && isAdmin && (
        <div className="space-y-5 text-xs">

          {/* Export / Download */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3 shadow-sm">
              <h3 className="text-sm font-bold text-slate-800">Download Backup</h3>
              <p className="text-slate-500 text-[11px] leading-relaxed flex-1">Download the full school database as a portable JSON file you can store safely.</p>
              <div>
                <button
                  onClick={exportJson}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg inline-flex items-center gap-2 transition-colors text-xs"
                >
                  <Download className="w-3.5 h-3.5" /> Download JSON Backup
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3 shadow-sm">
              <h3 className="text-sm font-bold text-slate-800">Restore from Backup</h3>
              <p className="text-slate-500 text-[11px] leading-relaxed flex-1">Upload a previously downloaded JSON backup file to restore all data.</p>
              <div>
                <label className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg cursor-pointer transition-colors text-xs">
                  <Upload className="w-3.5 h-3.5" /> Upload & Restore JSON
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      try {
                        const parsed = JSON.parse(await f.text());
                        await restoreBackup({ backupData: parsed }).unwrap();
                        dispatch(smsApi.util.resetApiState());
                        dispatch(pushToast({ message: 'Data restored successfully.' }));
                      } catch (err) {
                        dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Invalid or corrupted JSON file.' }));
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Reset — wipe everything to blank */}
          <div className="bg-rose-50 border border-rose-300 rounded-xl p-5 space-y-3 shadow-sm">
            <h3 className="text-sm font-bold text-rose-900 flex items-center gap-2">
              <RotateCcw className="w-4 h-4" /> Reset System to Zero
            </h3>
            <p className="text-rose-800 text-[11px] leading-relaxed">
              Permanently deletes <strong>every student, staff member, fee invoice, payment, attendance record,
              exam, expense, income, payroll slip, message, complaint, and audit log</strong> from the entire system.
              Your school settings, classes, subjects, and fee structures are kept.
              Only your Admin account remains so you can log back in and start fresh.
              <br /><strong>This cannot be undone.</strong>
            </p>
            <div className="flex gap-2 max-w-sm">
              <input
                type="text"
                placeholder="Type RESET to confirm"
                value={resetTxt}
                onChange={(e) => setResetTxt(e.target.value)}
                className="flex-1 px-3 py-2 border border-rose-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-rose-400 text-xs"
              />
              <button
                disabled={resettingDemo}
                onClick={async () => {
                  if (resettingDemo) return;
                  try {
                    await resetDemo(resetTxt).unwrap();
                    dispatch(smsApi.util.resetApiState());
                    dispatch(pushToast({ message: 'Done. All data deleted. System is now blank and ready.' }));
                    setResetTxt('');
                  } catch (err) {
                    dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Type RESET to confirm.' }));
                  }
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors whitespace-nowrap text-xs"
              >
                {resettingDemo ? 'Resetting…' : 'Reset'}
              </button>
            </div>
          </div>

        </div>
      )}

      {/* Create User Modal */}
      <Modal open={uModal} onClose={() => setUModal(false)} title="Create User" maxWidth="max-w-md">
        <form onSubmit={async (e) => { e.preventDefault(); try { await createUser(uForm).unwrap(); dispatch(pushToast({ message: 'User created.' })); setUModal(false); } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to create user.' })); } }} className="space-y-3 text-xs">
          <input type="text" required placeholder="Full Name" value={uForm.name} onChange={(e) => setUForm({ ...uForm, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          <input type="email" required placeholder="Email" value={uForm.email} onChange={(e) => setUForm({ ...uForm, email: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          <input type="text" inputMode="tel" maxLength={15} placeholder="+92 300 1234567" value={uForm.phone} onChange={(e) => setUForm({ ...uForm, phone: formatPakPhoneInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
          <select value={uForm.role} onChange={(e) => setUForm({ ...uForm, role: e.target.value })} className="w-full px-3 py-2 border rounded-lg">{Object.values(ROLE_NAMES).filter((r) => isAdmin || r !== ROLE_NAMES.ADMIN).map((r) => <option key={r} value={r}>{r}</option>)}</select>
          <PasswordInput required minLength={6} placeholder="Password (min 6 chars)" value={uForm.password} onChange={(e) => setUForm({ ...uForm, password: e.target.value })} />
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setUModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button><button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Create</button></div>
        </form>
      </Modal>

      {/* Edit User & Role Modal */}
      <Modal open={Boolean(editUser)} onClose={() => setEditUser(null)} title="Edit User & Role" maxWidth="max-w-md">
        {editUser && (
          <form onSubmit={async (e) => { e.preventDefault(); try { const res = await updateUser(editUser).unwrap(); if (editUser.id === user?.id && res?.data) { dispatch(updateCurrentUser({ name: res.data.name, role: res.data.role, phone: res.data.phone, email: res.data.email })); } dispatch(pushToast({ message: 'User updated.' })); setEditUser(null); } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to update user.' })); } }} className="space-y-3 text-xs">
            <input type="text" required placeholder="Full Name" value={editUser.name} onChange={(e) => setEditUser({ ...editUser, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <input type="email" required placeholder="Email" value={editUser.email} onChange={(e) => setEditUser({ ...editUser, email: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <input type="text" inputMode="tel" maxLength={15} placeholder="+92 300 1234567" value={editUser.phone || ''} onChange={(e) => setEditUser({ ...editUser, phone: formatPakPhoneInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
            <select value={editUser.role} onChange={(e) => setEditUser({ ...editUser, role: e.target.value })} className="w-full px-3 py-2 border rounded-lg">{Object.values(ROLE_NAMES).filter((r) => isAdmin || r !== ROLE_NAMES.ADMIN).map((r) => <option key={r} value={r}>{r}</option>)}</select>
            <select value={editUser.status} onChange={(e) => setEditUser({ ...editUser, status: e.target.value })} className="w-full px-3 py-2 border rounded-lg"><option value="Active">Active</option><option value="Inactive">Inactive</option></select>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditUser(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button><button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Save Changes</button></div>
          </form>
        )}
      </Modal>

      {/* Reset User Password Modal */}
      <Modal open={Boolean(pwdUser)} onClose={() => setPwdUser(null)} title={`Reset Password — ${pwdUser?.name}`} maxWidth="max-w-sm">
        {pwdUser && (
          <form onSubmit={async (e) => { e.preventDefault(); try { await resetUserPassword({ id: pwdUser.id, newPassword: newPwd }).unwrap(); dispatch(pushToast({ message: 'Password reset.' })); setPwdUser(null); } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to reset password.' })); } }} className="space-y-3 text-xs">
            <PasswordInput required minLength={6} placeholder="New Password (min 6 chars)" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setPwdUser(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button><button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Reset</button></div>
          </form>
        )}
      </Modal>

      {/* Delete / Archive User Modal */}
      <Modal open={Boolean(delUser)} onClose={() => setDelUser(null)} title={`Delete User — ${delUser?.name || ''}`} maxWidth="max-w-md">
        {delUser && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await deleteUser({ id: delUser.id, reason: delReason || 'Deleted by School Admin' }).unwrap();
                dispatch(pushToast({ message: `${delUser.name} deleted and archived in Records & Archive.` }));
                setDelUser(null);
              } catch (err) {
                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to delete user.' }));
              }
            }}
            className="space-y-3 text-xs"
          >
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
              <strong>{delUser.name}</strong> ({delUser.role}) will be removed from active users and archived in <strong>Records &amp; Archive</strong> (including linked staff record, if any). You can restore or permanently delete it there.
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Reason for Deletion</label>
              <input
                type="text"
                value={delReason}
                onChange={(e) => setDelReason(e.target.value)}
                placeholder="e.g., Resigned / Account no longer needed"
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDelUser(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" disabled={deletingUser} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold">
                {deletingUser ? 'Archiving...' : 'Delete & Archive'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
