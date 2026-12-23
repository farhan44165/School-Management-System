import { useSelector } from 'react-redux';
import { ROLE_NAMES } from '../utils/pkHelpers.js';

export function useAuth() {
  const { token, user } = useSelector((s) => s.auth);
  return {
    token,
    user,
    isAuthenticated: Boolean(token && user),
    isAdmin: user?.role === ROLE_NAMES.ADMIN,
    isPrincipal: user?.role === ROLE_NAMES.PRINCIPAL,
    isPrincipalOrAdmin: [ROLE_NAMES.ADMIN, ROLE_NAMES.PRINCIPAL].includes(user?.role),
    isOfficeStaff: user?.role === ROLE_NAMES.STAFF,
    isTeacher: user?.role === ROLE_NAMES.TEACHER,
  };
}
