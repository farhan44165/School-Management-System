import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, Lock, Mail } from 'lucide-react';
import { useGetSchoolInfoQuery, useLoginMutation } from '../../services/smsApi.js';
import { setSession } from './authSlice.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PasswordInput from '../../components/ui/PasswordInput.jsx';

export default function LoginScreen() {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');

  const { data: schoolRes } = useGetSchoolInfoQuery();
  const [login, { isLoading }]  = useLoginMutation();
  const dispatch  = useDispatch();
  const navigate  = useNavigate();

  const school = schoolRes?.data;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await login({ email: email.trim().toLowerCase(), password }).unwrap();
      dispatch(setSession({ token: res.token, user: res.user }));
      dispatch(pushToast({ message: `Welcome, ${res.user.name}!` }));
      navigate('/');
    } catch (err) {
      setError(err?.data?.message || 'Invalid email or password.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-[#0b4f52] to-slate-950 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 max-w-md w-full p-7 animate-scale-in">

        {/* Logo + School Name */}
        <div className="text-center mb-7">
          <div className="w-16 h-16 bg-primary-600 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-md overflow-hidden">
            {school?.logoUrl ? (
              <img src={school.logoUrl} alt={school?.schoolName || 'Logo'} className="w-full h-full object-cover bg-white" />
            ) : (
              <GraduationCap className="w-9 h-9 text-white" />
            )}
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">{school?.schoolName || 'My School'}</h1>
          <p className="text-xs text-slate-500 mt-1">
            School Management System &middot; {school?.city || 'Pakistan'}
          </p>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
            {error}
          </div>
        )}

        {/* Login form */}
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-100"
                placeholder="name@school.edu.pk"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">Password</label>
            <PasswordInput
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full py-2.5 border border-slate-200 rounded-lg text-sm"
              placeholder="Enter your password"
              leftIcon={<Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />}
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg text-sm disabled:opacity-50 transition-colors shadow-sm mt-1"
          >
            {isLoading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

      </div>
    </div>
  );
}
