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
  { id: 'students',   label: 'My Class Students' },
  { id: 'attendance', label: 'My Attendance' },
  { id: 'exams',      label: 'My Class Results' },
];

const TYPES = [
  { id: 'students',    label: 'Students' },
  { id: 'classes',     label: 'Classes & Sections' },
  { id: 'attendance',  label: 'Staff Attendance' },
  { id: 'collections', label: 'Fee Collections' },
  { id: 'outstanding', label: 'Outstanding Fees' },
  { id: 'expenses',    label: 'Expenses' },
  { id: 'staff',       label: 'Staff & Salaries' },
  { id: 'exams',       label: 'Examinations' },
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
    (type === 'students'    && loadingStd)  ||
    (type === 'classes'     && loadingCls)  ||
    (type === 'attendance'  && loadingAtt)  ||
    (type === 'collections' && loadingPay)  ||
    (type === 'outstanding' && loadingOut)  ||
    (type === 'expenses'    && loadingExp)  ||
    (type === 'staff'       && loadingStf)  ||
    (type === 'exams'       && (loadingExams || loadingExRes));

  const school           = setRes?.data?.settings;
  const classes          = clsRes?.data || [];
  const selectedClassObj = classes.find((c) => c.id === classFilter);

  const rawRows = (() => {
    const q = search.toLowerCase().trim();
    switch (type) {
      case 'students':
        return (stdRes?.data || []).map((s) => ({
          AdmNo:  s.admissionNo,
          Name:   s.name,
          Class:  `${s.className || ''} - ${s.section || 'A'}`,
          Father: s.fatherName,
          Phone:  s.phone,
          Status: s.status,
        }));
      case 'classes':
        return classes
          .filter((c) => !q || (c.name || '').toLowerCase().includes(q))
          .map((c) => ({
            Class:    c.name,
            Sections: (c.sections || []).join(', '),
            Students: c.studentCount ?? 0,
            Tuition:  formatPKR(c.monthlyFee),
          }));
      case 'attendance':
        return (attRes?.data || [])
          .filter((a) => !q || (a.name || '').toLowerCase().includes(q) || (a.code || '').toLowerCase().includes(q))
          .map((a) => ({
            Code:    a.code,
            Staff:   a.name,
            Present: a.Present  ?? 0,
            Absent:  a.Absent   ?? 0,
            Late:    a.Late     ?? 0,
            Leave:   a.Leave    ?? 0,
            Rate:    `${a.attendanceRate ?? 0}%`,
          }));
      case 'collections':
        return (payRes?.data || [])
          .filter((p) => (!startDate || (p.paymentDate || '') >= startDate) && (!endDate || (p.paymentDate || '') <= endDate))
          .filter((p) => !q || (p.studentName || '').toLowerCase().includes(q) || (p.receiptNo || '').toLowerCase().includes(q))
          .map((p) => ({
            Receipt:   p.receiptNo,
            Student:   p.studentName,
            Amount:    formatPKR(p.amount),
            rawAmount: Number(p.amount || 0),
            Method:    p.method,
            Date:      formatPKDate(p.paymentDate),
          }));
      case 'outstanding':
        return (outRes?.data || [])
          .filter((o) => (!classFilter || o.className === selectedClassObj?.name))
          .filter((o) => (!sectionFilter || o.section === sectionFilter))
          .filter((o) => !q || (o.studentName || '').toLowerCase().includes(q) || (o.invoiceNo || '').toLowerCase().includes(q))
          .map((o) => ({
            Invoice:    o.invoiceNo,
            Student:    o.studentName,
            Class:      `${o.className || ''}${o.section ? `-${o.section}` : ''}`,
            Balance:    formatPKR(o.balance),
            rawBalance: Number(o.balance || 0),
            Status:     o.status,
          }));
      case 'expenses':
        return (expRes?.data || [])
          .filter((e) => (!startDate || (e.date || '') >= startDate) && (!endDate || (e.date || '') <= endDate))
          .filter((e) => !q || (e.title || '').toLowerCase().includes(q) || (e.category || '').toLowerCase().includes(q))
          .map((e) => ({
            Date:      formatPKDate(e.date),
            Category:  e.category,
            Amount:    formatPKR(e.amount),
            rawAmount: Number(e.amount || 0),
            Status:    e.status,
          }));
      case 'staff':
        return (stfRes?.data || [])
          .filter((s) => !q || (s.name || '').toLowerCase().includes(q) || (s.employeeCode || '').toLowerCase().includes(q))
          .map((s) => ({
            Code:   s.employeeCode,
            Name:   s.name,
            Role:   s.designation,
            Gross:  formatPKR(Number(s.basicSalary || 0) + Number(s.allowances || 0)),
            rawGross: Number(s.basicSalary || 0) + Number(s.allowances || 0),
            Status: s.status,
          }));
      case 'exams': {
        const examClsId   = exRes?.data?.exam?.classId || '';
        const allowedSecs = isTeacher ? (teacherInchargeMap[examClsId] || []) : null;
        return (exRes?.data?.results || [])
          .filter((r) => !isTeacher || (allowedSecs.length > 0 && allowedSecs.includes(r.section)))
          .filter((r) => !q || (r.studentName || '').toLowerCase().includes(q) || (r.admissionNo || '').toLowerCase().includes(q))
          .map((r) => ({
            Pos:      `#${r.position}`,
            Student:  r.studentName,
            Obtained: r.totalObtained,
            Pct:      `${r.percentage}%`,
            Grade:    r.grade,
            Result:   r.resultStatus,
          }));
      }
      default:
        return [];
    }
  })();

  const rows = rawRows.map(({ rawAmount, rawBalance, rawGross, ...rest }) => rest);
  const cols = rows.length ? Object.keys(rows[0]) : [];

  const summaryNote = (() => {
    if (type === 'collections') return `Total Collected: ${formatPKR(rawRows.reduce((s, r) => s + r.rawAmount, 0))}`;
    if (type === 'outstanding') return `Total Balance Due: ${formatPKR(rawRows.reduce((s, r) => s + r.rawBalance, 0))}`;
    if (type === 'expenses')    return `Total Expenses: ${formatPKR(rawRows.reduce((s, r) => s + r.rawAmount, 0))}`;
    if (type === 'staff')       return `Total Salaries: ${formatPKR(rawRows.reduce((s, r) => s + r.rawGross, 0))}`;
    return `${rows.length} records`;
  })();

  // KPI cards — never show "Matching Records", only meaningful stats
  const kpiCards = (() => {
    if (type === 'students') {
      const act  = rows.filter((r) => r.Status === 'Active').length;
      const inact = rows.filter((r) => r.Status === 'Inactive').length;
      const trn  = rows.filter((r) => r.Status === 'Transferred').length;
      return [
        { label: 'Total',       val: rows.length,  cls: 'text-slate-900' },
        { label: 'Active',      val: act,           cls: 'text-primary-700' },
        { label: 'Inactive',    val: inact,         cls: 'text-rose-600' },
        { label: 'Transferred', val: trn,           cls: 'text-purple-700' },
      ];
    }
    if (type === 'collections') {
      const gross   = rawRows.filter((r) => r.rawAmount > 0).reduce((s, r) => s + r.rawAmount, 0);
      const refunds = Math.abs(rawRows.filter((r) => r.rawAmount < 0).reduce((s, r) => s + r.rawAmount, 0));
      return [
        { label: 'Transactions', val: rows.length },
        { label: 'Gross',        val: formatPKR(gross),         cls: 'text-primary-700' },
        { label: 'Refunds',      val: formatPKR(refunds),       cls: 'text-rose-600' },
        { label: 'Net',          val: formatPKR(gross-refunds), cls: 'text-slate-900' },
      ];
    }
    if (type === 'outstanding') {
      const bal = rawRows.reduce((s, r) => s + r.rawBalance, 0);
      return [
        { label: 'Challans', val: rows.length },
        { label: 'Balance',  val: formatPKR(bal), cls: 'text-rose-600' },
      ];
    }
    if (type === 'exams') {
      const passed = rows.filter((r) => r.Result === 'Pass').length;
      const failed = rows.length - passed;
      const rate   = rows.length ? Math.round((passed / rows.length) * 100) : 0;
      return [
        { label: 'Appeared', val: rows.length },
        { label: 'Passed',   val: passed,     cls: 'text-primary-700' },
        { label: 'Failed',   val: failed,     cls: 'text-rose-600' },
        { label: 'Pass %',   val: `${rate}%`, cls: 'text-slate-900' },
      ];
    }
    if (type === 'staff') {
      const tot = rawRows.reduce((s, r) => s + r.rawGross, 0);
      return [
        { label: 'Total',    val: rows.length },
        { label: 'Active',   val: rows.filter((r) => r.Status === 'Active').length, cls: 'text-primary-700' },
        { label: 'Salaries', val: formatPKR(tot), cls: 'text-slate-900' },
      ];
    }
    if (type === 'attendance') {
      const totalPresent = rows.reduce((s, r) => s + Number(r.Present || 0), 0);
      const totalAbsent  = rows.reduce((s, r) => s + Number(r.Absent  || 0), 0);
      return [
        { label: 'Staff',   val: rows.length },
        { label: 'Present', val: totalPresent, cls: 'text-primary-700' },
        { label: 'Absent',  val: totalAbsent,  cls: 'text-rose-600' },
      ];
    }
    if (type === 'expenses') {
      const total    = rawRows.reduce((s, r) => s + r.rawAmount, 0);
      const approved = rawRows.filter((r) => r.Status === 'Approved').reduce((s, r) => s + r.rawAmount, 0);
      return [
        { label: 'Count',    val: rows.length },
        { label: 'Total',    val: formatPKR(total),    cls: 'text-slate-900' },
        { label: 'Approved', val: formatPKR(approved), cls: 'text-primary-700' },
      ];
    }
    if (type === 'classes') {
      const totalStudents = rows.reduce((s, r) => s + Number(r.Students || 0), 0);
      return [
        { label: 'Classes',  val: rows.length },
        { label: 'Students', val: totalStudents, cls: 'text-primary-700' },
      ];
    }
    return [];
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

  const activeTypes = isTeacher ? TEACHER_TYPES : TYPES;

  return (
    <div>
      {/* ── Mobile header ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-2 mb-3 no-print sm:hidden">
        <div>
          <h2 className="text-base font-bold text-slate-900">Reports</h2>
          <p className="text-[11px] text-slate-500">CSV exports &amp; printable reports</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={handleExport} disabled={!rows.length} className="flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg disabled:opacity-50">
            <Download className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => window.print()} className="flex items-center gap-1 px-2.5 py-1.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>
      </div>
      {/* ── Desktop header ────────────────────────────────────────── */}
      <div className="hidden sm:block">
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
      </div>

      {/* ── Report type tabs — hidden scrollbar ───────────────────── */}
      <div className="mb-4 no-print overflow-x-auto" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
        <div className="inline-flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 w-max">
          {activeTypes.map((t) => (
            <button
              key={t.id}
              onClick={() => { setType(t.id); resetFilters(); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                type === t.id ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Filters bar ───────────────────────────────────────────── */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 mb-4 no-print space-y-2">
        {/* Search row — always shown */}
        <div className="flex gap-2">
          <SearchInput className="flex-1" placeholder="Search in report..." value={search} onChange={setSearch} />
          {hasFilters && (
            <button type="button" onClick={resetFilters} className="shrink-0 px-2.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center gap-1 text-xs font-semibold">
              <RotateCcw className="w-3.5 h-3.5" /><span className="hidden sm:inline">Reset</span>
            </button>
          )}
        </div>

        {/* Students / Outstanding — class + section + status */}
        {(type === 'students' || type === 'outstanding') && (
          <div className="grid grid-cols-3 gap-2 text-xs">
            <select value={classFilter} onChange={(e) => { setClassFilter(e.target.value); setSectionFilter(''); }} className="px-2 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="">All Classes</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={sectionFilter} disabled={!classFilter} onChange={(e) => setSectionFilter(e.target.value)} className="px-2 py-2 border border-slate-200 rounded-lg bg-white disabled:bg-slate-50 disabled:text-slate-400">
              <option value="">{classFilter ? 'All Sec' : 'Class First'}</option>
              {(selectedClassObj?.sections || []).map((sec) => <option key={sec} value={sec}>Sec {sec}</option>)}
            </select>
            {type === 'students' && (
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-2 py-2 border border-slate-200 rounded-lg bg-white">
                <option value="">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Transferred">Transferred</option>
              </select>
            )}
          </div>
        )}

        {/* Attendance / Collections / Expenses — date range */}
        {(type === 'attendance' || type === 'collections' || type === 'expenses') && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-2 py-2 border border-slate-200 rounded-lg" placeholder="From" />
            <input type="date" value={endDate}   onChange={(e) => setEndDate(e.target.value)}   className="px-2 py-2 border border-slate-200 rounded-lg" placeholder="To" />
          </div>
        )}

        {/* Expenses — status filter */}
        {type === 'expenses' && (
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-lg bg-white text-xs">
            <option value="">All Statuses</option>
            <option value="Approved">Approved</option>
            <option value="Pending">Pending</option>
            <option value="Rejected">Rejected</option>
          </select>
        )}

        {/* Staff — status filter */}
        {type === 'staff' && (
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-lg bg-white text-xs">
            <option value="">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        )}

        {/* Exams — exam picker */}
        {type === 'exams' && (
          <select value={examId} onChange={(e) => setExamId(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-lg bg-white text-xs">
            {examsList.length === 0 && <option value="">No Examinations Found</option>}
            {examsList.map((e) => <option key={e.id} value={e.id}>{e.title} ({e.className})</option>)}
          </select>
        )}
      </div>

      {/* ── KPI cards — always single row ─────────────────────────── */}
      {!isTabLoading && kpiCards.length > 0 && (
        <div className="grid gap-2.5 mb-4 text-xs" style={{ gridTemplateColumns: `repeat(${kpiCards.length}, minmax(0, 1fr))` }}>
          {kpiCards.map((k) => (
            <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
              <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium leading-tight">{k.label}</div>
              <div className={`text-base sm:text-lg font-bold mt-1 leading-tight ${k.cls || 'text-slate-900'}`}>{k.val}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Report table / cards ──────────────────────────────────── */}
      {isTabLoading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : (
        <div className="print-sheet bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {/* Report title bar */}
          <div className="p-3 sm:p-4 border-b bg-slate-50/70 flex flex-wrap justify-between items-start gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                {school?.schoolName || 'My School'} — {activeTypes.find((t) => t.id === type)?.label} Report
              </h3>
              <p className="text-[10px] text-slate-500 mt-0.5 hidden sm:block">
                {school?.address} · {school?.phone} · Printed: {formatPKDate(karachiToday())} (PKT)
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-primary-50 border border-primary-200 font-semibold text-primary-800 text-[10.5px] whitespace-nowrap">
              {summaryNote}
            </span>
          </div>

          {rows.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">No records found for the selected filters.</div>
          ) : (
            <>
              {/* ── Mobile cards (< sm) ─────────────────────────── */}
              <div className="sm:hidden divide-y divide-slate-100">
                {rows.map((r, i) => {
                  if (type === 'students') return (
                    <div key={i} className="p-3 flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-sm flex items-center justify-center shrink-0">
                        {(r.Name || '?').charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-slate-900 text-[13px] truncate">{r.Name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-mono text-primary-700">{r.AdmNo}</span> · {r.Class}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">{r.Father}</div>
                      </div>
                      <Badge label={r.Status} />
                    </div>
                  );
                  if (type === 'classes') return (
                    <div key={i} className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 text-[13px]">{r.Class}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">Sections: {r.Sections} · {r.Students} students</div>
                      </div>
                      <div className="text-xs font-bold text-primary-700 shrink-0">{r.Tuition}</div>
                    </div>
                  );
                  if (type === 'attendance') return (
                    <div key={i} className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 text-[13px] truncate">{r.Staff}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{r.Code}</div>
                      </div>
                      <div className="shrink-0 text-right text-[11px]">
                        <div className="font-bold text-primary-700">{r.Rate}</div>
                        <div className="text-slate-500">P:{r.Present} A:{r.Absent} L:{r.Late}</div>
                      </div>
                    </div>
                  );
                  if (type === 'collections') return (
                    <div key={i} className="p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-slate-900 text-[13px] truncate">{r.Student}</div>
                        <div className="font-bold text-primary-700 text-xs shrink-0">{r.Amount}</div>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        <span className="font-mono">{r.Receipt}</span> · {r.Method} · {r.Date}
                      </div>
                    </div>
                  );
                  if (type === 'outstanding') return (
                    <div key={i} className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 text-[13px] truncate">{r.Student}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-mono text-primary-700">{r.Invoice}</span> · {r.Class}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-bold text-rose-600 text-xs">{r.Balance}</div>
                        <Badge label={r.Status} />
                      </div>
                    </div>
                  );
                  if (type === 'expenses') return (
                    <div key={i} className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 text-[13px] truncate">{r.Category}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{r.Date}</div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-bold text-slate-900 text-xs">{r.Amount}</div>
                        <Badge label={r.Status} />
                      </div>
                    </div>
                  );
                  if (type === 'staff') return (
                    <div key={i} className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 text-[13px] truncate">{r.Name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-mono text-primary-700">{r.Code}</span> · {r.Role}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-bold text-primary-700 text-xs">{r.Gross}</div>
                        <Badge label={r.Status} />
                      </div>
                    </div>
                  );
                  if (type === 'exams') return (
                    <div key={i} className="p-3 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-600 font-bold text-xs flex items-center justify-center shrink-0">
                        {r.Pos}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-slate-900 text-[13px] truncate">{r.Student}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{r.Obtained} marks · {r.Pct} · Grade {r.Grade}</div>
                      </div>
                      <Badge label={r.Result} />
                    </div>
                  );
                  // fallback
                  return (
                    <div key={i} className="p-3 text-xs text-slate-700">
                      {cols.map((c) => <span key={c} className="mr-3"><strong>{c}:</strong> {r[c]}</span>)}
                    </div>
                  );
                })}
              </div>

              {/* ── Desktop table (≥ sm) ─────────────────────────── */}
              <div className="hidden sm:block overflow-x-auto thin-scroll">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b text-[10.5px] text-slate-500 uppercase whitespace-nowrap">
                      {cols.map((c) => <th key={c} className="py-2.5 px-4 font-semibold">{c}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50 transition-colors">
                        {cols.map((c) => (
                          <td key={c} className="py-2.5 px-4 whitespace-nowrap">
                            {(c === 'Status' || c === 'Result') ? <Badge label={r[c]} /> : r[c]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
