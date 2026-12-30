import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { clearSession } from '../features/auth/authSlice.js';
import { setPendingCount } from '../app/offlineSlice.js';
import { enqueueOfflineMutation } from './offlineSync.js';

const rawBase = fetchBaseQuery({
  baseUrl: '/api',
  prepareHeaders: (headers, { getState }) => {
    const token = getState().auth.token;
    if (token) headers.set('authorization', `Bearer ${token}`);
    return headers;
  },
});

const baseWithAuthGuard = async (args, api, extra) => {
  const isMutation = typeof args === 'object' && args.method && args.method !== 'GET';
  const urlStr = typeof args === 'string' ? args : args?.url || '';
  const isBinaryUpload = (typeof FormData !== 'undefined' && args?.body instanceof FormData) || urlStr.startsWith('/uploads');

  if (isMutation && !isBinaryUpload && !navigator.onLine && !urlStr.startsWith('/auth/')) {
    const { count } = enqueueOfflineMutation({ url: urlStr, method: args.method, body: args.body });
    api.dispatch(setPendingCount(count));
    return {
      data: {
        success: true,
        offlineQueued: true,
        data: args.body || {},
        message: 'Saved offline. Will sync automatically when internet reconnects.',
      },
    };
  }

  const res = await rawBase(args, api, extra);
  if (res.error?.status === 401 && !urlStr.startsWith('/auth/login')) {
    api.dispatch(clearSession());
    api.dispatch(smsApi.util.resetApiState());
  }

  if (isMutation && !isBinaryUpload && res.error?.status === 'FETCH_ERROR' && !urlStr.startsWith('/auth/')) {
    const { count } = enqueueOfflineMutation({ url: urlStr, method: args.method, body: args.body });
    api.dispatch(setPendingCount(count));
    return {
      data: {
        success: true,
        offlineQueued: true,
        data: args.body || {},
        message: 'Server unreachable. Saved offline for automatic sync.',
      },
    };
  }
  return res;
};

export const smsApi = createApi({
  reducerPath: 'smsApi',
  baseQuery: baseWithAuthGuard,
  tagTypes: ['Dashboard', 'Students', 'Academics', 'Attendance', 'StudentAttendance', 'Fees', 'Finance', 'Staff', 'Exams', 'Timetable', 'Events', 'Users', 'Settings', 'Records', 'Communication', 'Complaints'],
  endpoints: (b) => ({
    getSchoolInfo: b.query({ query: () => '/school-info', providesTags: ['Settings'] }),
    login: b.mutation({ query: (body) => ({ url: '/auth/login', method: 'POST', body }) }),
    logout: b.mutation({ query: () => ({ url: '/auth/logout', method: 'POST' }) }),
    changePassword: b.mutation({ query: (body) => ({ url: '/auth/change-password', method: 'POST', body }) }),

    getDashboard: b.query({ query: () => '/reports/dashboard', providesTags: ['Dashboard'] }),
    getOutstandingReport: b.query({ query: () => '/reports/outstanding-fees', providesTags: ['Fees'] }),

    getStudents: b.query({ query: (params = {}) => ({ url: '/students', params }), providesTags: ['Students'] }),
    getNextAdmNo: b.query({ query: () => '/students/next-admission-no', providesTags: ['Students'] }),
    getNextRollNo: b.query({ query: (params = {}) => ({ url: '/students/next-roll-no', params }), providesTags: ['Students'] }),
    getStudent: b.query({ query: (id) => `/students/${id}`, providesTags: ['Students'] }),
    createStudent: b.mutation({ query: (body) => ({ url: '/students', method: 'POST', body }), invalidatesTags: ['Students', 'Dashboard', 'Academics', 'Records'] }),
    updateStudent: b.mutation({ query: ({ id, ...body }) => ({ url: `/students/${id}`, method: 'PUT', body }), invalidatesTags: ['Students', 'Dashboard', 'Academics', 'Records'] }),
    archiveStudent: b.mutation({ query: ({ id, reason }) => ({ url: `/students/${id}`, method: 'DELETE', body: { reason } }), invalidatesTags: ['Students', 'Dashboard', 'Academics', 'Records'] }),

    getSessions: b.query({ query: () => '/academics/sessions', providesTags: ['Academics'] }),
    createSession: b.mutation({ query: (body) => ({ url: '/academics/sessions', method: 'POST', body }), invalidatesTags: ['Academics', 'Settings'] }),
    updateSession: b.mutation({ query: ({ id, ...body }) => ({ url: `/academics/sessions/${id}`, method: 'PUT', body }), invalidatesTags: ['Academics', 'Settings', 'Dashboard'] }),
    activateSession: b.mutation({ query: (id) => ({ url: `/academics/sessions/${id}/activate`, method: 'PATCH' }), invalidatesTags: ['Academics', 'Settings', 'Dashboard'] }),
    getClasses: b.query({ query: () => '/academics/classes', providesTags: ['Academics'] }),
    createClass: b.mutation({ query: (body) => ({ url: '/academics/classes', method: 'POST', body }), invalidatesTags: ['Academics', 'Fees'] }),
    editClass: b.mutation({ query: ({ id, ...body }) => ({ url: `/academics/classes/${id}`, method: 'PUT', body }), invalidatesTags: ['Academics', 'Fees'] }),
    deleteClass: b.mutation({ query: (id) => ({ url: `/academics/classes/${id}`, method: 'DELETE' }), invalidatesTags: ['Academics', 'Fees'] }),
    addSectionToClass: b.mutation({ query: ({ classId, section }) => ({ url: `/academics/classes/${classId}/sections`, method: 'POST', body: { section } }), invalidatesTags: ['Academics'] }),
    updateClassAssignments: b.mutation({ query: ({ classId, ...body }) => ({ url: `/academics/classes/${classId}/assignments`, method: 'PUT', body }), invalidatesTags: ['Academics', 'Students', 'Exams'] }),
    getSubjects: b.query({ query: () => '/academics/subjects', providesTags: ['Academics'] }),
    createSubject: b.mutation({ query: (body) => ({ url: '/academics/subjects', method: 'POST', body }), invalidatesTags: ['Academics', 'Records'] }),
    updateSubject: b.mutation({ query: ({ id, ...body }) => ({ url: `/academics/subjects/${id}`, method: 'PUT', body }), invalidatesTags: ['Academics', 'Exams', 'Timetable', 'Records'] }),
    getPromotionPreview: b.query({ query: (params = {}) => ({ url: '/academics/promotion-preview', params }), providesTags: ['Students', 'Academics', 'Exams'] }),
    promoteStudents: b.mutation({ query: (body) => ({ url: '/academics/promote', method: 'POST', body }), invalidatesTags: ['Students', 'Academics', 'Dashboard', 'Records'] }),
    transferStudent: b.mutation({ query: (body) => ({ url: '/academics/transfer', method: 'POST', body }), invalidatesTags: ['Students', 'Academics', 'Dashboard', 'Records'] }),

    getAttendance: b.query({ query: (params = {}) => ({ url: '/attendance', params }), providesTags: ['Attendance'] }),
    markAttendance: b.mutation({ query: (body) => ({ url: '/attendance/mark', method: 'POST', body }), invalidatesTags: ['Attendance', 'Dashboard', 'Records'] }),
    selfCheckAttendance: b.mutation({ query: (body) => ({ url: '/attendance/self-check', method: 'POST', body }), invalidatesTags: ['Attendance', 'Dashboard', 'Records'] }),
    getStudentAttendance: b.query({ query: (params = {}) => ({ url: '/student-attendance', params }), providesTags: ['StudentAttendance'] }),
    getStudentAttendanceSummary: b.query({ query: (params = {}) => ({ url: '/student-attendance/summary', params }), providesTags: ['StudentAttendance'] }),
    markStudentAttendance: b.mutation({ query: (body) => ({ url: '/student-attendance/mark', method: 'POST', body }), invalidatesTags: ['StudentAttendance', 'Dashboard', 'Exams', 'Records'] }),
    sendAbsentAlert: b.mutation({ query: (body) => ({ url: '/student-attendance/absent-alert', method: 'POST', body }), invalidatesTags: ['Communication', 'Records', 'StudentAttendance'] }),
    getAttendanceReport: b.query({ query: (params = {}) => ({ url: '/attendance/report', params }), providesTags: ['Attendance'] }),

    getFeeStructures: b.query({ query: () => '/fees/structures', providesTags: ['Fees'] }),
    updateFeeStructure: b.mutation({ query: ({ classId, ...body }) => ({ url: `/fees/structures/${classId}`, method: 'PUT', body }), invalidatesTags: ['Fees', 'Academics'] }),
    getFeeInvoices: b.query({ query: (params = {}) => ({ url: '/fees/invoices', params }), providesTags: ['Fees'] }),
    createFeeInvoice: b.mutation({ query: (body) => ({ url: '/fees/invoices', method: 'POST', body }), invalidatesTags: ['Fees', 'Dashboard', 'Records'] }),
    updateFeeInvoice: b.mutation({ query: ({ id, ...body }) => ({ url: `/fees/invoices/${id}`, method: 'PUT', body }), invalidatesTags: ['Fees', 'Dashboard', 'Records'] }),
    deleteFeeInvoice: b.mutation({ query: (id) => ({ url: `/fees/invoices/${id}`, method: 'DELETE' }), invalidatesTags: ['Fees', 'Dashboard', 'Records'] }),
    generateMonthlyInvoices: b.mutation({ query: (body) => ({ url: '/fees/invoices/generate-monthly', method: 'POST', body }), invalidatesTags: ['Fees', 'Dashboard', 'Records'] }),
    getFeePayments: b.query({ query: () => '/fees/payments', providesTags: ['Fees'] }),
    collectFeePayment: b.mutation({ query: (body) => ({ url: '/fees/payments', method: 'POST', body }), invalidatesTags: ['Fees', 'Finance', 'Dashboard', 'Records'] }),
    recordFeeRefund: b.mutation({ query: (body) => ({ url: '/fees/refunds', method: 'POST', body }), invalidatesTags: ['Fees', 'Finance', 'Dashboard', 'Records'] }),

    getFinanceSummary: b.query({ query: (params = {}) => ({ url: '/finance/summary', params }), providesTags: ['Finance'] }),
    getIncomes: b.query({ query: () => '/finance/incomes', providesTags: ['Finance'] }),
    createIncome: b.mutation({ query: (body) => ({ url: '/finance/incomes', method: 'POST', body }), invalidatesTags: ['Finance', 'Dashboard'] }),
    updateIncome: b.mutation({ query: ({ id, ...body }) => ({ url: `/finance/incomes/${id}`, method: 'PUT', body }), invalidatesTags: ['Finance', 'Dashboard', 'Records'] }),
    deleteIncome: b.mutation({ query: (id) => ({ url: `/finance/incomes/${id}`, method: 'DELETE' }), invalidatesTags: ['Finance', 'Dashboard', 'Records'] }),
    bulkDeleteIncomes: b.mutation({ query: (body) => ({ url: '/finance/incomes/bulk-delete', method: 'POST', body }), invalidatesTags: ['Finance', 'Dashboard', 'Records'] }),
    getExpenses: b.query({ query: (params = {}) => ({ url: '/finance/expenses', params }), providesTags: ['Finance'] }),
    createExpense: b.mutation({ query: (body) => ({ url: '/finance/expenses', method: 'POST', body }), invalidatesTags: ['Finance', 'Dashboard'] }),
    updateExpense: b.mutation({ query: ({ id, ...body }) => ({ url: `/finance/expenses/${id}`, method: 'PUT', body }), invalidatesTags: ['Finance', 'Dashboard', 'Records'] }),
    deleteExpense: b.mutation({ query: (id) => ({ url: `/finance/expenses/${id}`, method: 'DELETE' }), invalidatesTags: ['Finance', 'Dashboard', 'Records'] }),
    bulkDeleteExpenses: b.mutation({ query: (body) => ({ url: '/finance/expenses/bulk-delete', method: 'POST', body }), invalidatesTags: ['Finance', 'Dashboard', 'Records'] }),
    approveExpense: b.mutation({ query: (id) => ({ url: `/finance/expenses/${id}/approve`, method: 'PATCH' }), invalidatesTags: ['Finance', 'Dashboard'] }),
    rejectExpense: b.mutation({ query: ({ id, reason }) => ({ url: `/finance/expenses/${id}/reject`, method: 'PATCH', body: { reason } }), invalidatesTags: ['Finance', 'Dashboard'] }),
    saveBudget: b.mutation({ query: (body) => ({ url: '/finance/budgets', method: 'POST', body }), invalidatesTags: ['Finance'] }),

    getStaff: b.query({ query: (params = {}) => ({ url: '/staff', params }), providesTags: ['Staff'] }),
    createStaff: b.mutation({ query: (body) => ({ url: '/staff', method: 'POST', body }), invalidatesTags: ['Staff', 'Users', 'Dashboard', 'Academics', 'Attendance', 'Timetable'] }),
    updateStaff: b.mutation({ query: ({ id, ...body }) => ({ url: `/staff/${id}`, method: 'PUT', body }), invalidatesTags: ['Staff', 'Users', 'Dashboard', 'Academics', 'Attendance', 'Timetable'] }),
    getLeaves: b.query({ query: () => '/staff/leaves', providesTags: ['Staff'] }),
    createLeave: b.mutation({ query: (body) => ({ url: '/staff/leaves', method: 'POST', body }), invalidatesTags: ['Staff'] }),
    reviewLeave: b.mutation({ query: ({ id, status }) => ({ url: `/staff/leaves/${id}/review`, method: 'PATCH', body: { status } }), invalidatesTags: ['Staff', 'Dashboard'] }),
    getPayroll: b.query({ query: (params = {}) => ({ url: '/staff/payroll', params }), providesTags: ['Staff', 'Finance'] }),
    generatePayroll: b.mutation({ query: (body) => ({ url: '/staff/payroll/generate', method: 'POST', body }), invalidatesTags: ['Staff', 'Finance', 'Dashboard', 'Records'] }),
    updatePayroll: b.mutation({ query: ({ id, ...body }) => ({ url: `/staff/payroll/${id}`, method: 'PATCH', body }), invalidatesTags: ['Staff', 'Finance', 'Dashboard', 'Records'] }),
    bulkUpdatePayrollStatus: b.mutation({ query: (body) => ({ url: '/staff/payroll/bulk-status', method: 'PATCH', body }), invalidatesTags: ['Staff', 'Finance', 'Dashboard', 'Records'] }),

    getExams: b.query({ query: (params = {}) => ({ url: '/examinations', params }), providesTags: ['Exams'] }),
    createExam: b.mutation({ query: (body) => ({ url: '/examinations', method: 'POST', body }), invalidatesTags: ['Exams', 'Records'] }),
    updateExam: b.mutation({ query: ({ id, ...body }) => ({ url: `/examinations/${id}`, method: 'PUT', body }), invalidatesTags: ['Exams', 'Records'] }),
    getExamResults: b.query({ query: (id) => `/examinations/${id}/results`, providesTags: ['Exams'] }),
    saveExamMarks: b.mutation({ query: ({ id, entries }) => ({ url: `/examinations/${id}/marks`, method: 'POST', body: { entries } }), invalidatesTags: ['Exams'] }),
    unlockExamMarks: b.mutation({ query: ({ id, ...body }) => ({ url: `/examinations/${id}/unlock-marks`, method: 'POST', body }), invalidatesTags: ['Exams'] }),
    publishExam: b.mutation({ query: ({ id, published }) => ({ url: `/examinations/${id}/publish`, method: 'PATCH', body: { published } }), invalidatesTags: ['Exams'] }),
    deleteExam: b.mutation({ query: (id) => ({ url: `/examinations/${id}`, method: 'DELETE' }), invalidatesTags: ['Exams'] }),

    getTimetable: b.query({ query: (params = {}) => ({ url: '/timetable', params }), providesTags: ['Timetable'] }),
    createTimetableSlot: b.mutation({ query: (body) => ({ url: '/timetable', method: 'POST', body }), invalidatesTags: ['Timetable'] }),
    deleteTimetableSlot: b.mutation({ query: (id) => ({ url: `/timetable/${id}`, method: 'DELETE' }), invalidatesTags: ['Timetable'] }),
    saveTimetableConfig: b.mutation({ query: (body) => ({ url: '/timetable/config', method: 'PUT', body }), invalidatesTags: ['Timetable', 'Settings'] }),

    getEvents: b.query({ query: () => '/events', providesTags: ['Events'] }),
    createEvent: b.mutation({ query: (body) => ({ url: '/events', method: 'POST', body }), invalidatesTags: ['Events', 'Dashboard'] }),
    updateEvent: b.mutation({ query: ({ id, ...body }) => ({ url: `/events/${id}`, method: 'PUT', body }), invalidatesTags: ['Events', 'Dashboard'] }),
    deleteEvent: b.mutation({ query: (id) => ({ url: `/events/${id}`, method: 'DELETE' }), invalidatesTags: ['Events', 'Dashboard'] }),

    getRecords: b.query({ query: (params = {}) => ({ url: '/records', params }), providesTags: ['Records'] }),
    restoreArchivedStudent: b.mutation({ query: (id) => ({ url: `/records/students/${id}/restore`, method: 'POST' }), invalidatesTags: ['Records', 'Students', 'Academics', 'Dashboard'] }),
    permanentDeleteArchivedStudent: b.mutation({ query: ({ id, password }) => ({ url: `/records/students/${id}/permanent`, method: 'DELETE', body: { password } }), invalidatesTags: ['Records', 'Dashboard'] }),
    restoreArchivedUser: b.mutation({ query: (id) => ({ url: `/records/users/${id}/restore`, method: 'POST' }), invalidatesTags: ['Records', 'Users', 'Staff', 'Dashboard'] }),
    permanentDeleteArchivedUser: b.mutation({ query: ({ id, password }) => ({ url: `/records/users/${id}/permanent`, method: 'DELETE', body: { password } }), invalidatesTags: ['Records', 'Dashboard'] }),
    clearHistory: b.mutation({ query: ({ adminEmail, password }) => ({ url: '/records/history/clear', method: 'POST', body: { adminEmail, password } }), invalidatesTags: ['Records', 'Dashboard', 'Settings'] }),
    getDocumentLogs: b.query({ query: (params = {}) => ({ url: '/records/documents', params }), providesTags: ['Records'] }),
    logDocument: b.mutation({ query: (body) => ({ url: '/records/documents', method: 'POST', body }), invalidatesTags: ['Records', 'Dashboard'] }),
    deleteDocumentLog: b.mutation({ query: (id) => ({ url: `/records/documents/${id}`, method: 'DELETE' }), invalidatesTags: ['Records', 'Dashboard'] }),
    clearDocumentLogs: b.mutation({ query: () => ({ url: '/records/documents/clear', method: 'POST' }), invalidatesTags: ['Records', 'Dashboard'] }),
    restoreDocumentLog: b.mutation({ query: (id) => ({ url: `/records/documents/${id}/restore`, method: 'POST' }), invalidatesTags: ['Records', 'Dashboard'] }),
    permanentDeleteDocumentLog: b.mutation({ query: (id) => ({ url: `/records/documents/${id}/permanent`, method: 'DELETE' }), invalidatesTags: ['Records', 'Dashboard'] }),
    getResultCards: b.query({ query: (params = {}) => ({ url: '/records/result-cards', params }), providesTags: ['Records', 'Exams'] }),
    saveResultCard: b.mutation({ query: (body) => ({ url: '/records/result-cards', method: 'POST', body }), invalidatesTags: ['Records', 'Exams', 'Dashboard'] }),
    deleteResultCard: b.mutation({ query: ({ id, password }) => ({ url: `/records/result-cards/${id}`, method: 'DELETE', body: { password } }), invalidatesTags: ['Records', 'Exams', 'Dashboard'] }),
    restoreResultCard: b.mutation({ query: (id) => ({ url: `/records/result-cards/${id}/restore`, method: 'POST' }), invalidatesTags: ['Records', 'Exams', 'Dashboard'] }),
    permanentDeleteResultCard: b.mutation({ query: (id) => ({ url: `/records/result-cards/${id}/permanent`, method: 'DELETE' }), invalidatesTags: ['Records', 'Exams', 'Dashboard'] }),

    getUsers: b.query({ query: () => '/users', providesTags: ['Users'] }),
    createUser: b.mutation({ query: (body) => ({ url: '/users', method: 'POST', body }), invalidatesTags: ['Users', 'Staff', 'Dashboard', 'Academics', 'Attendance', 'Timetable'] }),
    updateUser: b.mutation({ query: ({ id, ...body }) => ({ url: `/users/${id}`, method: 'PUT', body }), invalidatesTags: ['Users', 'Staff', 'Dashboard', 'Academics', 'Attendance', 'Timetable', 'Records'] }),
    toggleUserStatus: b.mutation({ query: ({ id, status }) => ({ url: `/users/${id}/status`, method: 'PATCH', body: { status } }), invalidatesTags: ['Users'] }),
    resetUserPassword: b.mutation({ query: ({ id, newPassword }) => ({ url: `/users/${id}/reset-password`, method: 'POST', body: { newPassword } }), invalidatesTags: ['Users'] }),
    deleteUser: b.mutation({ query: ({ id, reason }) => ({ url: `/users/${id}`, method: 'DELETE', body: { reason } }), invalidatesTags: ['Users', 'Staff', 'Records', 'Dashboard', 'Academics', 'Attendance', 'Timetable'] }),

    getComplaintRecipients: b.query({ query: () => '/complaints/recipients', providesTags: ['Users', 'Staff'] }),
    getComplaints: b.query({ query: (params = {}) => ({ url: '/complaints', params }), providesTags: ['Complaints'] }),
    createComplaint: b.mutation({ query: (body) => ({ url: '/complaints', method: 'POST', body }), invalidatesTags: ['Complaints', 'Records', 'Dashboard'] }),
    updateComplaint: b.mutation({ query: ({ id, ...body }) => ({ url: `/complaints/${id}`, method: 'PUT', body }), invalidatesTags: ['Complaints', 'Records', 'Dashboard'] }),
    deleteComplaint: b.mutation({ query: (id) => ({ url: `/complaints/${id}`, method: 'DELETE' }), invalidatesTags: ['Complaints', 'Records', 'Dashboard'] }),
    replyComplaint: b.mutation({ query: ({ id, text }) => ({ url: `/complaints/${id}/reply`, method: 'POST', body: { text } }), invalidatesTags: ['Complaints', 'Records', 'Dashboard'] }),
    updateComplaintStatus: b.mutation({ query: ({ id, status }) => ({ url: `/complaints/${id}/status`, method: 'PATCH', body: { status } }), invalidatesTags: ['Complaints', 'Records', 'Dashboard'] }),

    getMessages: b.query({ query: (params = {}) => ({ url: '/communication', params }), providesTags: ['Communication'] }),
    sendMessage: b.mutation({ query: (body) => ({ url: '/communication', method: 'POST', body }), invalidatesTags: ['Communication', 'Dashboard', 'Records'] }),
    deleteMessage: b.mutation({ query: (id) => ({ url: `/communication/${id}`, method: 'DELETE' }), invalidatesTags: ['Communication'] }),
    bulkDeleteMessages: b.mutation({ query: (ids) => ({ url: '/communication/bulk-delete', method: 'POST', body: { ids } }), invalidatesTags: ['Communication', 'Dashboard', 'Records'] }),
    clearMessages: b.mutation({ query: (channel = 'all') => ({ url: '/communication/clear', method: 'POST', body: { channel } }), invalidatesTags: ['Communication', 'Dashboard', 'Records'] }),

    getSettings: b.query({ query: () => '/settings', providesTags: ['Settings'] }),
    updateSettings: b.mutation({ query: (body) => ({ url: '/settings', method: 'PUT', body }), invalidatesTags: ['Settings', 'Dashboard'] }),
    uploadFile: b.mutation({
      query: ({ file, category = 'misc', prefix = 'file' }) => {
        const fd = new FormData();
        fd.append('category', category);
        fd.append('prefix', prefix);
        fd.append('file', file);
        return { url: '/uploads', method: 'POST', body: fd };
      },
    }),
    uploadFiles: b.mutation({
      query: ({ files, category = 'misc', prefix = 'doc' }) => {
        const fd = new FormData();
        fd.append('category', category);
        fd.append('prefix', prefix);
        for (const f of files) fd.append('files', f);
        return { url: '/uploads/multiple', method: 'POST', body: fd };
      },
    }),
    getAuditLogs: b.query({ query: () => '/settings/audit-logs', providesTags: ['Settings', 'Dashboard', 'Records'] }),
    getBackups: b.query({ query: () => '/settings/backups', providesTags: ['Settings'] }),
    createBackup: b.mutation({ query: () => ({ url: '/settings/backups', method: 'POST' }), invalidatesTags: ['Settings'] }),
    restoreBackup: b.mutation({
      query: (body) => ({ url: '/settings/restore', method: 'POST', body }),
      invalidatesTags: ['Dashboard', 'Students', 'Academics', 'Attendance', 'StudentAttendance', 'Fees', 'Finance', 'Staff', 'Exams', 'Timetable', 'Events', 'Users', 'Settings', 'Records', 'Communication'],
    }),
    resetDemoData: b.mutation({
      query: (confirmText) => ({ url: '/settings/reset-demo', method: 'POST', body: { confirmText } }),
      invalidatesTags: ['Dashboard', 'Students', 'Academics', 'Attendance', 'StudentAttendance', 'Fees', 'Finance', 'Staff', 'Exams', 'Timetable', 'Events', 'Users', 'Settings', 'Records', 'Communication'],
    }),
    clearAllData: b.mutation({
      query: ({ confirmText, password }) => ({ url: '/settings/clear-all', method: 'POST', body: { confirmText, password } }),
      invalidatesTags: ['Dashboard', 'Students', 'Academics', 'Attendance', 'StudentAttendance', 'Fees', 'Finance', 'Staff', 'Exams', 'Timetable', 'Events', 'Users', 'Settings', 'Records', 'Communication'],
    }),
  }),
});

export const {
  useGetSchoolInfoQuery,
  useLoginMutation, useLogoutMutation, useChangePasswordMutation,
  useGetDashboardQuery, useGetOutstandingReportQuery,
  useGetStudentsQuery, useGetNextAdmNoQuery, useGetNextRollNoQuery, useGetStudentQuery, useCreateStudentMutation, useUpdateStudentMutation, useArchiveStudentMutation,
  useGetSessionsQuery, useCreateSessionMutation, useUpdateSessionMutation, useActivateSessionMutation, useGetClassesQuery, useCreateClassMutation, useEditClassMutation, useDeleteClassMutation, useAddSectionToClassMutation, useUpdateClassAssignmentsMutation, useGetSubjectsQuery, useCreateSubjectMutation, useUpdateSubjectMutation, useGetPromotionPreviewQuery, usePromoteStudentsMutation, useTransferStudentMutation,
  useGetAttendanceQuery, useMarkAttendanceMutation, useSelfCheckAttendanceMutation, useGetStudentAttendanceQuery, useGetStudentAttendanceSummaryQuery, useMarkStudentAttendanceMutation, useSendAbsentAlertMutation, useGetAttendanceReportQuery,
  useGetFeeStructuresQuery, useUpdateFeeStructureMutation, useGetFeeInvoicesQuery, useCreateFeeInvoiceMutation, useUpdateFeeInvoiceMutation, useDeleteFeeInvoiceMutation, useGenerateMonthlyInvoicesMutation, useGetFeePaymentsQuery, useCollectFeePaymentMutation, useRecordFeeRefundMutation,
  useGetFinanceSummaryQuery, useGetIncomesQuery, useCreateIncomeMutation, useUpdateIncomeMutation, useDeleteIncomeMutation, useBulkDeleteIncomesMutation, useGetExpensesQuery, useCreateExpenseMutation, useUpdateExpenseMutation, useDeleteExpenseMutation, useBulkDeleteExpensesMutation, useApproveExpenseMutation, useRejectExpenseMutation, useSaveBudgetMutation,
  useGetStaffQuery, useCreateStaffMutation, useUpdateStaffMutation, useGetLeavesQuery, useCreateLeaveMutation, useReviewLeaveMutation, useGetPayrollQuery, useGeneratePayrollMutation, useUpdatePayrollMutation, useBulkUpdatePayrollStatusMutation,
  useGetExamsQuery, useCreateExamMutation, useUpdateExamMutation, useGetExamResultsQuery, useSaveExamMarksMutation, useUnlockExamMarksMutation, usePublishExamMutation, useDeleteExamMutation,
  useGetTimetableQuery, useCreateTimetableSlotMutation, useDeleteTimetableSlotMutation, useSaveTimetableConfigMutation,
  useGetEventsQuery, useCreateEventMutation, useUpdateEventMutation, useDeleteEventMutation,
  useGetRecordsQuery, useRestoreArchivedStudentMutation, usePermanentDeleteArchivedStudentMutation, useRestoreArchivedUserMutation, usePermanentDeleteArchivedUserMutation, useClearHistoryMutation, useGetDocumentLogsQuery, useLogDocumentMutation,
  useDeleteDocumentLogMutation, useClearDocumentLogsMutation, useRestoreDocumentLogMutation, usePermanentDeleteDocumentLogMutation, useGetResultCardsQuery, useSaveResultCardMutation, useDeleteResultCardMutation, useRestoreResultCardMutation, usePermanentDeleteResultCardMutation,
  useGetUsersQuery, useCreateUserMutation, useUpdateUserMutation, useToggleUserStatusMutation, useResetUserPasswordMutation, useDeleteUserMutation,
  useGetComplaintRecipientsQuery, useGetComplaintsQuery, useCreateComplaintMutation, useUpdateComplaintMutation, useDeleteComplaintMutation, useReplyComplaintMutation, useUpdateComplaintStatusMutation,
  useGetMessagesQuery, useSendMessageMutation, useDeleteMessageMutation, useBulkDeleteMessagesMutation, useClearMessagesMutation,
  useGetSettingsQuery, useUpdateSettingsMutation, useUploadFileMutation, useUploadFilesMutation, useGetAuditLogsQuery, useGetBackupsQuery, useCreateBackupMutation, useRestoreBackupMutation, useResetDemoDataMutation, useClearAllDataMutation,
} = smsApi;
