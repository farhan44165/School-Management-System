import { Component, Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './hooks/useAuth.js';
import ToastHost from './components/ui/ToastHost.jsx';
import AppShell from './components/layout/AppShell.jsx';
import LoginScreen from './features/auth/LoginScreen.jsx';
import { TableSkeleton } from './components/ui/Skeleton.jsx';
import { ROLE_NAMES } from './utils/pkHelpers.js';

const DashboardScreen = lazy(() => import('./features/dashboard/DashboardScreen.jsx'));
const StudentsScreen = lazy(() => import('./features/students/StudentsScreen.jsx'));
const AdmissionScreen = lazy(() => import('./features/students/AdmissionScreen.jsx'));
const AcademicsScreen = lazy(() => import('./features/academics/AcademicsScreen.jsx'));
const StudentAttendanceScreen = lazy(() => import('./features/attendance/StudentAttendanceScreen.jsx'));
const AttendanceScreen = lazy(() => import('./features/attendance/AttendanceScreen.jsx'));
const FeesScreen = lazy(() => import('./features/fees/FeesScreen.jsx'));
const FinanceScreen = lazy(() => import('./features/finance/FinanceScreen.jsx'));
const StaffScreen = lazy(() => import('./features/staff/StaffScreen.jsx'));
const ExamsScreen = lazy(() => import('./features/exams/ExamsScreen.jsx'));
const ResultsScreen = lazy(() => import('./features/exams/ResultsScreen.jsx'));
const TimetableScreen = lazy(() => import('./features/timetable/TimetableScreen.jsx'));
const EventsScreen = lazy(() => import('./features/events/EventsScreen.jsx'));
const DocumentsScreen = lazy(() => import('./features/documents/DocumentsScreen.jsx'));
const ReportsScreen = lazy(() => import('./features/reports/ReportsScreen.jsx'));
const RecordsScreen = lazy(() => import('./features/records/RecordsScreen.jsx'));
const CommunicationScreen = lazy(() => import('./features/communication/CommunicationScreen.jsx'));
const ComplaintsScreen = lazy(() => import('./features/complaints/ComplaintsScreen.jsx'));
const SettingsScreen = lazy(() => import('./features/settings/SettingsScreen.jsx'));

const { ADMIN, PRINCIPAL, STAFF } = ROLE_NAMES;

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F7FB] p-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full text-center shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">Something went wrong</h2>
            <p className="text-xs text-slate-500">{this.state.error?.message || 'An unexpected error occurred.'}</p>
            <button
              onClick={() => { this.setState({ hasError: false, error: null }); window.location.reload(); }}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function Guard({ children, roles }) {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function LazyPage({ children }) {
  return (
    <Suspense fallback={<div className="py-4"><TableSkeleton rows={6} cols={5} /></div>}>
      {children}
    </Suspense>
  );
}

export default function App() {
  const { isAuthenticated } = useAuth();

  return (
    <ErrorBoundary>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ToastHost />
        <Routes>
          <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <LoginScreen />} />
          <Route path="/" element={<Guard><AppShell /></Guard>}>
            <Route index element={<LazyPage><DashboardScreen /></LazyPage>} />
            <Route path="students" element={<LazyPage><StudentsScreen /></LazyPage>} />
            <Route path="admissions" element={<Guard roles={[ADMIN, PRINCIPAL, STAFF]}><LazyPage><AdmissionScreen /></LazyPage></Guard>} />
            <Route path="academics" element={<LazyPage><AcademicsScreen /></LazyPage>} />
            <Route path="student-attendance" element={<LazyPage><StudentAttendanceScreen /></LazyPage>} />
            <Route path="attendance" element={<LazyPage><AttendanceScreen /></LazyPage>} />
            <Route path="fees" element={<Guard roles={[ADMIN, PRINCIPAL, STAFF]}><LazyPage><FeesScreen /></LazyPage></Guard>} />
            <Route path="finance" element={<Guard roles={[ADMIN, PRINCIPAL, STAFF]}><LazyPage><FinanceScreen /></LazyPage></Guard>} />
            <Route path="staff" element={<LazyPage><StaffScreen /></LazyPage>} />
            <Route path="examinations" element={<LazyPage><ExamsScreen /></LazyPage>} />
            <Route path="results" element={<LazyPage><ResultsScreen /></LazyPage>} />
            <Route path="timetable" element={<LazyPage><TimetableScreen /></LazyPage>} />
            <Route path="events" element={<LazyPage><EventsScreen /></LazyPage>} />
            <Route path="communication" element={<LazyPage><CommunicationScreen /></LazyPage>} />
            <Route path="complaints" element={<LazyPage><ComplaintsScreen /></LazyPage>} />
            <Route path="documents" element={<Guard roles={[ADMIN, PRINCIPAL, STAFF]}><LazyPage><DocumentsScreen /></LazyPage></Guard>} />
            <Route path="reports" element={<LazyPage><ReportsScreen /></LazyPage>} />
            <Route path="records" element={<Guard roles={[ADMIN, PRINCIPAL, STAFF]}><LazyPage><RecordsScreen /></LazyPage></Guard>} />
            <Route path="settings" element={<Guard roles={[ADMIN, PRINCIPAL]}><LazyPage><SettingsScreen /></LazyPage></Guard>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
