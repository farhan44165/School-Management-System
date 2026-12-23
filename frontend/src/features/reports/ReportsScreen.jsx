import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Download, Printer, RotateCcw } from 'lucide-react';
import {
  useGetStudentsQuery, useGetClassesQuery, useGetAttendanceReportQuery, useGetFeePaymentsQuery,
  useGetOutstandingReportQuery, useGetExpensesQuery, useGetStaffQuery, useGetExamsQuery,
  useGetExamResultsQuery, useGetSettingsQuery,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { TableSkeleton } from '../../components/ui/Skeleton.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { downloadCSV, formatPKDate, formatPKR, karachiToday } from '../../utils/pkHelpers.js';

const TEACHER_TYPES = [
  { id: 'students', label: 'My Class Students' },
  { id: 'attendance', label: 'My Attendance' },
  { id: 'exams', label: 'My Class Results' },
];

const TYPES = [
  { id: 'students', label: 'Students' },
  { id: 'classes', label: 'Classes & Sections' },
  { id: 'attendance', label: 'Staff Attendance' },
  { id: 'collections', label: 'Fee Collections' },
  { id: 'outstanding', label: 'Outstanding Fees' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'staff', label: 'Staff & Salaries' },
  { id: 'exams', label: 'Examinations' },
];

export default function ReportsScreen() {
  const dispatch = useDispatch();
  const { user, isTeacher } = useAuth();
  const [type, setType] = useState('students');
  const [classFilter, setClassFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [examId, setExamId] = useState('');

  const { data: setRes } = useGetSettingsQuery();
  const { data: stdRes, isLoading: loadingStd } = useGetStudentsQuery({ classId: classFilter, section: sectionFilter, status: statusFilter, search, limit: 1000 });
  const { data: clsRes, isLoading: loadingCls } = useGetClassesQuery();
  const { data: attRes, isLoading: loadingAtt } = useGetAttendanceReportQuery({ startDate, endDate });
  const { data: payRes, isLoading: loadingPay } = useGetFeePaymentsQuery(undefined, { skip: isTeacher });
  const { data: outRes, isLoading: loadingOut } = useGetOutstandingReportQuery(undefined, { skip: isTeacher });
  const { data: expRes, isLoading: loadingExp } = useGetExpensesQuery({ status: statusFilter }, { skip: isTeacher });
  const { data: stfRes, isLoading: loadingStf } = useGetStaffQuery({ status: statusFilter }, { skip: isTeacher });
  const { data: examsRes, isLoading: loadingExams } = useGetExamsQuery();

  const allExams = examsRes?.data || [];
  const teacherInchargeMap = (() => {
    if (!isTeacher) return {};
    const m = {};
    for (const c of clsRes?.data || []) {
      for (const [sec, tid] of Object.entries(c.sectionTeachers || {})) {
        if (tid === (user?.staffId || '')) {
          if (!m[c.id]) m[c.id] = [];
          m[c.id].push(sec);
        }
      }
    }
    return m;
  })();
  const examsList = isTeacher
    ? allExams.filter((ex) => Boolean(teacherInchargeMap[ex.classId]))
    : allExams;
  useEffect(() => {
    if (examsList.length > 0 && !examId) setExamId(examsList[0].id);
  }, [examsList, examId]);

  const { data: exRes, isLoading: loadingExRes } = useGetExamResultsQuery(examId, { skip: !examId });

  const isTabLoading =
    (type === 'students' && loadingStd) ||
    (type === 'classes' && loadingCls) ||
    (type === 'attendance' && loadingAtt) ||
    (type === 'collections' && loadingPay) ||
    (type === 'outstanding' && loadingOut) ||
    (type === 'expenses' && loadingExp) ||
    (type === 'staff' && loadingStf) ||
    (type === 'exams' && (loadingExams || loadingExRes));

  const school = setRes?.data?.settings;
  const classes = clsRes?.data || [];
  const selectedClassObj = classes.find((c) => c.id === classFilter);

  const rawRows = (() => {
    const q = search.toLowerCase().trim();
    switch (type) {
      case 'students':
        return (stdRes?.data || []).map((s) => ({
          AdmNo: s.admissionNo,
          Name: s.name,
          Class: `${s.className || ''} - Sec ${s.section || 'A'}`,
          Father: s.fatherName,
          Phone: s.phone,
          City: s.city,
          Status: s.status,
        }));
      case 'classes':
        return classes
          .filter((c) => !q || (c.name || '').toLowerCase().includes(q))
          .map((c) => ({
            Class: c.name,
            Sections: (c.sections || []).join(', '),
            Students: c.studentCount ?? 0,
            Tuition: formatPKR(c.monthlyFee),
          }));
      case 'attendance':
        return (attRes?.data || [])
          .filter((a) => !q || (a.name || '').toLowerCase().includes(q) || (a.code || '').toLowerCase().includes(q))
          .map((a) => ({
            Code: a.code,
            Staff: a.name,
            Designation: a.designation,
            Present: a.Present ?? 0,
            Absent: a.Absent ?? 0,
            Late: a.Late ?? 0,
            Leave: a.Leave ?? 0,
            Rate: `${a.attendanceRate ?? 0}%`,
          }));
      case 'collections':
        return (payRes?.data || [])
          .filter((p) => (!startDate || (p.paymentDate || '') >= startDate) && (!endDate || (p.paymentDate || '') <= endDate))
          .filter((p) => !q || (p.studentName || '').toLowerCase().includes(q) || (p.receiptNo || '').toLowerCase().includes(q))
          .map((p) => ({
            Receipt: p.receiptNo,
            Type: p.type,
            Student: p.studentName,
            Amount: formatPKR(p.amount),
            rawAmount: Number(p.amount || 0),
            Method: p.method,
            Date: formatPKDate(p.paymentDate),
          }));
      case 'outstanding':
        return (outRes?.data || [])
          .filter((o) => (!classFilter || o.className === selectedClassObj?.name))
          .filter((o) => (!sectionFilter || o.section === sectionFilter))
          .filter((o) => !q || (o.studentName || '').toLowerCase().includes(q) || (o.invoiceNo || '').toLowerCase().includes(q))
          .map((o) => ({
            Invoice: o.invoiceNo,
            Student: o.studentName,
            Class: `${o.className || ''}${o.section ? ` - ${o.section}` : ''}`,
            Phone: o.phone || '-',
            Total: formatPKR(o.totalAmount),
            Balance: formatPKR(o.balance),
            rawBalance: Number(o.balance || 0),
            Status: o.status,
          }));
      case 'expenses':
        return (expRes?.data || [])
          .filter((e) => (!startDate || (e.date || '') >= startDate) && (!endDate || (e.date || '') <= endDate))
          .filter((e) => !q || (e.title || '').toLowerCase().includes(q) || (e.category || '').toLowerCase().includes(q))
          .map((e) => ({
            Date: formatPKDate(e.date),
            Title: e.title,
            Category: e.category,
            Vendor: e.vendor || '-',
            Amount: formatPKR(e.amount),
            rawAmount: Number(e.amount || 0),
            Status: e.status,
          }));
      case 'staff':
        return (stfRes?.data || [])
          .filter((s) => !q || (s.name || '').toLowerCase().includes(q) || (s.employeeCode || '').toLowerCase().includes(q))
          .map((s) => ({
            Code: s.employeeCode,
            Name: s.name,
            Designation: s.designation,
            Basic: formatPKR(s.basicSalary),
            Allowances: formatPKR(s.allowances),
            Gross: formatPKR(Number(s.basicSalary || 0) + Number(s.allowances || 0)),
            rawGross: Number(s.basicSalary || 0) + Number(s.allowances || 0),
            Status: s.status,
          }));
      case 'exams': {
        const examClsId = exRes?.data?.exam?.classId || '';
        const allowedSecs = isTeacher ? (teacherInchargeMap[examClsId] || []) : null;
        return (exRes?.data?.results || [])
          .filter((r) => !isTeacher || (allowedSecs.length > 0 && allowedSecs.includes(r.section)))
          .filter((r) => !q || (r.studentName || '').toLowerCase().includes(q) || (r.admissionNo || '').toLowerCase().includes(q))
          .map((r) => ({
            Pos: `#${r.position}`,
            AdmNo: r.admissionNo,
            Student: r.studentName,
            Obtained: r.totalObtained,
            Max: r.totalMax,
            Pct: `${r.percentage}%`,
            Grade: r.grade,
            Result: r.resultStatus,
          }));
      }
      default:
        return [];
    }
  })();

  const rows = rawRows.map(({ rawAmount, rawBalance, rawGross, ...rest }) => rest);
  const cols = rows.length ? Object.keys(rows[0]) : [];

  const summaryNote = (() => {
    if (type === 'collections') return `Total Net Collected: ${formatPKR(rawRows.reduce((s, r) => s + r.rawAmount, 0))}`;
    if (type === 'outstanding') return `Total Outstanding Balance: ${formatPKR(rawRows.reduce((s, r) => s + r.rawBalance, 0))}`;
    if (type === 'expenses') return `Total Expenses Listed: ${formatPKR(rawRows.reduce((s, r) => s + r.rawAmount, 0))}`;
    if (type === 'staff') return `Total Monthly Gross Payroll: ${formatPKR(rawRows.reduce((s, r) => s + r.rawGross, 0))}`;
    return `${rows.length} record(s) found`;
  })();

  const kpiCards = (() => {
    if (type === 'students') {
      const act = rows.filter((r) => r.Status === 'Active').length;
      const inact = rows.filter((r) => r.Status === 'Inactive').length;
      const trn = rows.filter((r) => r.Status === 'Transferred').length;
      return [
        { label: 'Total Listed', val: rows.length },
        { label: 'Active', val: act, cls: 'text-primary-700' },
        { label: 'Inactive', val: inact, cls: 'text-rose-600' },
        { label: 'Transferred', val: trn, cls: 'text-purple-700' },
      ];
    }
    if (type === 'collections') {
      const gross = rawRows.filter((r) => r.rawAmount > 0).reduce((s, r) => s + r.rawAmount, 0);
      const refunds = Math.abs(rawRows.filter((r) => r.rawAmount < 0).reduce((s, r) => s + r.rawAmount, 0));
      return [
        { label: 'Transactions', val: rows.length },
        { label: 'Gross Collected', val: formatPKR(gross), cls: 'text-primary-700' },
        { label: 'Refunds', val: formatPKR(refunds), cls: 'text-rose-600' },
        { label: 'Net Revenue', val: formatPKR(gross - refunds), cls: 'text-slate-900' },
      ];
    }
    if (type === 'outstanding') {
      const bal = rawRows.reduce((s, r) => s + r.rawBalance, 0);
      return [
        { label: 'Pending Challans', val: rows.length },
        { label: 'Total Balance Due', val: formatPKR(bal), cls: 'text-rose-600' },
      ];
    }
    if (type === 'exams') {
      const passed = rows.filter((r) => r.Result === 'Pass').length;
      const failed = rows.length - passed;
      const rate = rows.length ? Math.round((passed / rows.length) * 100) : 0;
      return [
        { label: 'Students Appeared', val: rows.length },
        { label: 'Passed', val: passed, cls: 'text-primary-700' },
        { label: 'Failed', val: failed, cls: 'text-rose-600' },
        { label: 'Pass Percentage', val: `${rate}%`, cls: 'text-slate-900' },
      ];
    }
    if (type === 'staff') {
      const tot = rawRows.reduce((s, r) => s + r.rawGross, 0);
      return [
        { label: 'Staff Listed', val: rows.length },
        { label: 'Active', val: rows.filter((r) => r.Status === 'Active').length, cls: 'text-primary-700' },
        { label: 'Monthly Gross Payroll', val: formatPKR(tot), cls: 'text-slate-900' },
      ];
    }
    return [{ label: 'Matching Records', val: rows.length }];
  })();

  const hasFilters = Boolean(search || classFilter || sectionFilter || startDate || endDate || statusFilter);

  const resetFilters = () => {
    setSearch('');
    setClassFilter('');
    setSectionFilter('');
    setStartDate('');
    setEndDate('');
    setStatusFilter('');
  };

  const handleExport = () => {
    if (!rows.length) return;
    const filename = `${type}-report.csv`;
    downloadCSV(filename, rows);
    dispatch(pushToast({ message: `Exported ${filename} (${rows.length} rows).` }));
  };

  return (
    <div>
      <PageHeader
        title="School Reports & CSV Exports"
        subtitle="Filterable, printable reports and CSV downloads for every school department"
        actions={
          <>
            <button onClick={handleExport} disabled={!rows.length} className="px-3.5 py-2 bg-white border hover:bg-slate-50 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors">
              <Download className="w-4 h-4" /> Export CSV
            </button>
            <button onClick={() => window.print()} className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors">
              <Printer className="w-4 h-4" /> Print Report
            </button>
          </>
        }
      />

      <div className="inline-flex flex-wrap gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 mb-4 no-print">
        {(isTeacher ? TEACHER_TYPES : TYPES).map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setType(t.id);
              resetFilters();
            }}
            className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all ${type === t.id ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Dynamic Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-4 flex flex-wrap items-center gap-3 text-xs no-print">
        <SearchInput
          className="flex-1 min-w-[200px]"
          placeholder="Search in report..."
          value={search}
          onChange={setSearch}
        />

        {(type === 'students' || type === 'outstanding') && (
          <>
            <select value={classFilter} onChange={(e) => { setClassFilter(e.target.value); setSectionFilter(''); }} className="px-3 py-2 border rounded-lg bg-white">
              <option value="">All Classes</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={sectionFilter} disabled={!classFilter} onChange={(e) => setSectionFilter(e.target.value)} className="px-3 py-2 border rounded-lg bg-white disabled:bg-slate-50 disabled:text-slate-400">
              <option value="">{classFilter ? 'All Sections' : 'Select Class First'}</option>
              {(selectedClassObj?.sections || []).map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
            </select>
          </>
        )}

        {(type === 'attendance' || type === 'collections' || type === 'expenses') && (
          <>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-2 border rounded-lg" title="From Date" />
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-2 border rounded-lg" title="To Date" />
          </>
        )}

        {type === 'exams' && (
          <select value={examId} onChange={(e) => setExamId(e.target.value)} className="px-3 py-2 border rounded-lg bg-white min-w-[220px]">
            {examsList.length === 0 && <option value="">No Examinations Found</option>}
            {examsList.map((e) => <option key={e.id} value={e.id}>{e.title} ({e.className})</option>)}
          </select>
        )}

        {(type === 'students' || type === 'expenses' || type === 'staff') && (
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
            <option value="">All Statuses</option>
            {type === 'students' && <><option value="Active">Active</option><option value="Inactive">Inactive</option><option value="Transferred">Transferred</option></>}
            {type === 'expenses' && <><option value="Approved">Approved</option><option value="Pending">Pending</option><option value="Rejected">Rejected</option></>}
            {type === 'staff' && <><option value="Active">Active</option><option value="Inactive">Inactive</option></>}
          </select>
        )}

        {hasFilters && (
          <button type="button" onClick={resetFilters} className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1 transition-colors">
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        )}
      </div>

      {!isTabLoading && (
        <div className={`grid grid-cols-2 ${kpiCards.length === 1 ? 'sm:grid-cols-1' : kpiCards.length === 2 ? 'sm:grid-cols-2' : kpiCards.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} gap-3 mb-4 text-xs`}>
          {kpiCards.map((k) => (
            <div key={k.label} className="bg-white border border-slate-200/80 rounded-xl p-3.5 shadow-sm">
              <div className="text-[11px] text-slate-500 font-medium">{k.label}</div>
              <div className={`text-lg font-bold mt-0.5 ${k.cls || 'text-slate-900'}`}>{k.val}</div>
            </div>
          ))}
        </div>
      )}

      {isTabLoading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <div className="print-sheet bg-white border rounded-xl shadow-sm overflow-x-auto text-xs">
          <div className="p-4 border-b flex flex-wrap justify-between items-center gap-2 bg-slate-50/70">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{school?.schoolName || 'My School'} — {(isTeacher ? TEACHER_TYPES : TYPES).find((t) => t.id === type)?.label} Report</h3>
              <p className="text-[11px] text-slate-500">{school?.address} · {school?.phone} · Printed: {formatPKDate(karachiToday())} (PKT)</p>
            </div>
            <span className="px-3 py-1 rounded-full bg-primary-50 border border-primary-200 font-semibold text-primary-800">{summaryNote}</span>
          </div>
          {rows.length === 0 ? (
            <div className="p-8 text-center text-slate-400">No records found matching your report filters.</div>
          ) : (
            <table className="w-full text-left">
              <thead><tr className="bg-slate-50 border-b text-[11px] text-slate-500 uppercase whitespace-nowrap">{cols.map((c) => <th key={c} className="py-2.5 px-4">{c}</th>)}</tr></thead>
              <tbody className="divide-y">{rows.map((r, i) => <tr key={i} className="hover:bg-slate-50 transition-colors">{cols.map((c) => <td key={c} className="py-2.5 px-4 whitespace-nowrap">{(c === 'Status' || c === 'Result') ? <Badge label={r[c]} /> : r[c]}</td>)}</tr>)}</tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
