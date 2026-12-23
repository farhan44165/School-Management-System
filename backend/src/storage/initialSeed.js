import bcrypt from 'bcryptjs';
import { USER_ROLES } from '../config/env.js';
import { monthKarachiKey, timestampKarachi, todayKarachiISO } from '../utils/dateKarachi.js';

function buildInitialSeed() {
  const today    = todayKarachiISO();
  const month    = monthKarachiKey();
  const nowTs    = timestampKarachi();
  const prevMonth = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 7);
  })();

  // ─── helpers ────────────────────────────────────────────────────────────────
  function calcAge(dobISO) {
    return Math.floor((Date.now() - new Date(dobISO)) / (365.25 * 24 * 60 * 60 * 1000));
  }

  // ─── meta ───────────────────────────────────────────────────────────────────
  const meta = {
    schemaVersion       : 2,
    schoolCode          : 'GHS-GRT',
    lastUpdated         : nowTs,
    nextAdmissionSeq    : 31,
    nextInvoiceSeq      : 2041,
    nextReceiptSeq      : 7021,
    lastAutoBillingMonth: null,
    lastAutoPayrollMonth: null,
  };

  // ─── settings ───────────────────────────────────────────────────────────────
  const settings = {
    schoolName      : 'Govt. High School Gujrat',
    tagline         : 'Excellence in Education Since 1965',
    registrationNo  : 'BISE-GRT-55821',
    address         : 'G.T Road, Gujrat',
    city            : 'Gujrat',
    province        : 'Punjab',
    phone           : '+92-53-3521234',
    mobile          : '+92-300-5504120',
    email           : 'info@ghsgujrat.edu.pk',
    website         : 'https://ghsgujrat.edu.pk',
    logoUrl         : '',
    currency        : 'PKR',
    currencySymbol  : 'Rs.',
    timezone        : 'Asia/Karachi',
    dateFormat      : 'DD-MM-YYYY',
    activeSessionId : 'sess_2026_27',

    timetableSlots: [
      { id: 'slot_1', label: 'Period 1',  startTime: '08:00', endTime: '08:45', isBreak: false },
      { id: 'slot_2', label: 'Period 2',  startTime: '08:45', endTime: '09:30', isBreak: false },
      { id: 'slot_3', label: 'Period 3',  startTime: '09:30', endTime: '10:15', isBreak: false },
      { id: 'slot_4', label: 'Break',     startTime: '10:15', endTime: '10:30', isBreak: true  },
      { id: 'slot_5', label: 'Period 4',  startTime: '10:30', endTime: '11:15', isBreak: false },
      { id: 'slot_6', label: 'Period 5',  startTime: '11:15', endTime: '12:00', isBreak: false },
      { id: 'slot_7', label: 'Period 6',  startTime: '12:00', endTime: '12:45', isBreak: false },
      { id: 'slot_8', label: 'Break',     startTime: '12:45', endTime: '13:00', isBreak: true  },
    ],

    feeSettings: {
      dueDayOfMonth       : 10,
      lateFeePerDay       : 50,
      allowPartialPayment : true,
      voucherFooterNote   : 'Payable via Cash, Meezan Bank Transfer, JazzCash, or Easypaisa.',
    },

    attendanceSettings: {
      schoolStartTime       : '08:00',
      lateThresholdMinutes  : 15,
    },

    gradingRules: [
      { grade: 'A+', minPercent: 90,    maxPercent: 100,   label: 'Outstanding'       },
      { grade: 'A',  minPercent: 80,    maxPercent: 89.99, label: 'Excellent'          },
      { grade: 'B',  minPercent: 70,    maxPercent: 79.99, label: 'Very Good'          },
      { grade: 'C',  minPercent: 60,    maxPercent: 69.99, label: 'Good'               },
      { grade: 'D',  minPercent: 50,    maxPercent: 59.99, label: 'Satisfactory'       },
      { grade: 'E',  minPercent: 40,    maxPercent: 49.99, label: 'Pass'               },
      { grade: 'F',  minPercent: 0,     maxPercent: 39.99, label: 'Needs Improvement'  },
    ],
  };

  // ─── academicSessions ───────────────────────────────────────────────────────
  const academicSessions = [
    { id: 'sess_2024_25', name: '2024-2025', startDate: '2024-04-01', endDate: '2025-03-31', status: 'Completed' },
    { id: 'sess_2025_26', name: '2025-2026', startDate: '2025-04-01', endDate: '2026-03-31', status: 'Completed' },
    { id: 'sess_2026_27', name: '2026-2027', startDate: '2026-04-01', endDate: '2027-03-31', status: 'Active'    },
  ];

  // ─── classes ────────────────────────────────────────────────────────────────
  const classes = [
    {
      id: 'cls_pg',   name: 'Playgroup', level: 0,  sections: ['A'],       monthlyFee: 4500,
      sectionTeachers: {}, subjectAssignments: [],
    },
    {
      id: 'cls_nur',  name: 'Nursery',   level: 1,  sections: ['A', 'B'],  monthlyFee: 5000,
      sectionTeachers: {}, subjectAssignments: [],
    },
    {
      id: 'cls_prep', name: 'Prep',      level: 2,  sections: ['A', 'B'],  monthlyFee: 5500,
      sectionTeachers: {}, subjectAssignments: [],
    },
    {
      id: 'cls_1',    name: 'Class 1',   level: 3,  sections: ['A', 'B'],  monthlyFee: 6000,
      sectionTeachers: {}, subjectAssignments: [],
    },
    {
      id: 'cls_2',    name: 'Class 2',   level: 4,  sections: ['A', 'B'],  monthlyFee: 6200,
      sectionTeachers: {}, subjectAssignments: [],
    },
    {
      id: 'cls_3',    name: 'Class 3',   level: 5,  sections: ['A', 'B'],  monthlyFee: 6500,
      sectionTeachers: {}, subjectAssignments: [],
    },
    {
      id: 'cls_4',    name: 'Class 4',   level: 6,  sections: ['A', 'B'],  monthlyFee: 6800,
      sectionTeachers: {}, subjectAssignments: [],
    },
    {
      id: 'cls_5',    name: 'Class 5',   level: 7,  sections: ['A', 'B'],  monthlyFee: 7000,
      sectionTeachers: {}, subjectAssignments: [],
    },
    {
      id: 'cls_6',    name: 'Class 6',   level: 8,  sections: ['A', 'B'],  monthlyFee: 7500,
      sectionTeachers: {}, subjectAssignments: [],
    },
    {
      id: 'cls_7',    name: 'Class 7',   level: 9,  sections: ['A', 'B'],  monthlyFee: 8000,
      sectionTeachers: {}, subjectAssignments: [],
    },
    {
      id: 'cls_8',    name: 'Class 8',   level: 10, sections: ['A', 'B'],  monthlyFee: 8500,
      sectionTeachers: {}, subjectAssignments: [],
    },
    {
      id: 'cls_9',    name: 'Class 9',   level: 11, sections: ['A', 'B'],  monthlyFee: 9500,
      sectionTeachers : { A: 'stf_02', B: 'stf_03' },
      subjectAssignments: [
        { subjectId: 'sub_phy',  teacherId: 'stf_02', section: 'A' },
        { subjectId: 'sub_math', teacherId: 'stf_02', section: 'A' },
        { subjectId: 'sub_che',  teacherId: 'stf_03', section: 'B' },
        { subjectId: 'sub_bio',  teacherId: 'stf_04', section: 'B' },
      ],
    },
    {
      id: 'cls_10',   name: 'Class 10',  level: 12, sections: ['A', 'B'],  monthlyFee: 10500,
      sectionTeachers : {},
      subjectAssignments: [
        { subjectId: 'sub_phy',  teacherId: 'stf_02', section: 'A' },
        { subjectId: 'sub_math', teacherId: 'stf_02', section: 'A' },
        { subjectId: 'sub_che',  teacherId: 'stf_03', section: 'B' },
        { subjectId: 'sub_bio',  teacherId: 'stf_04', section: 'B' },
      ],
    },
  ];

  // ─── subjects ───────────────────────────────────────────────────────────────
  const subjects = [
    { id: 'sub_eng',  name: 'English',           code: 'ENG', category: 'Compulsory' },
    { id: 'sub_urd',  name: 'Urdu',               code: 'URD', category: 'Compulsory' },
    { id: 'sub_math', name: 'Mathematics',        code: 'MTH', category: 'Compulsory' },
    { id: 'sub_isl',  name: 'Islamiyat',          code: 'ISL', category: 'Compulsory' },
    { id: 'sub_pst',  name: 'Pakistan Studies',   code: 'PST', category: 'Compulsory' },
    { id: 'sub_sci',  name: 'General Science',    code: 'GSC', category: 'Compulsory' },
    { id: 'sub_phy',  name: 'Physics',            code: 'PHY', category: 'Science'    },
    { id: 'sub_che',  name: 'Chemistry',          code: 'CHE', category: 'Science'    },
    { id: 'sub_bio',  name: 'Biology',            code: 'BIO', category: 'Science'    },
    { id: 'sub_cs',   name: 'Computer Science',   code: 'CSC', category: 'Science'    },
    { id: 'sub_naz',  name: 'Nazra Quran',        code: 'NAZ', category: 'Compulsory' },
  ];

  // ─── feeStructures ──────────────────────────────────────────────────────────
  const feeStructures = [
    { id: 'fs_pg',   classId: 'cls_pg',   tuition: 4500,  admission: 5000,  exam: 1500, lab: 0,    sports: 500 },
    { id: 'fs_nur',  classId: 'cls_nur',  tuition: 5000,  admission: 5000,  exam: 1500, lab: 0,    sports: 500 },
    { id: 'fs_prep', classId: 'cls_prep', tuition: 5500,  admission: 6000,  exam: 1500, lab: 0,    sports: 500 },
    { id: 'fs_1',    classId: 'cls_1',    tuition: 6000,  admission: 7000,  exam: 2000, lab: 500,  sports: 500 },
    { id: 'fs_2',    classId: 'cls_2',    tuition: 6200,  admission: 7000,  exam: 2000, lab: 500,  sports: 500 },
    { id: 'fs_3',    classId: 'cls_3',    tuition: 6500,  admission: 7000,  exam: 2000, lab: 500,  sports: 500 },
    { id: 'fs_4',    classId: 'cls_4',    tuition: 6800,  admission: 8000,  exam: 2000, lab: 500,  sports: 500 },
    { id: 'fs_5',    classId: 'cls_5',    tuition: 7000,  admission: 8000,  exam: 2000, lab: 500,  sports: 500 },
    { id: 'fs_6',    classId: 'cls_6',    tuition: 7500,  admission: 9000,  exam: 2500, lab: 1000, sports: 500 },
    { id: 'fs_7',    classId: 'cls_7',    tuition: 8000,  admission: 9000,  exam: 2500, lab: 1000, sports: 500 },
    { id: 'fs_8',    classId: 'cls_8',    tuition: 8500,  admission: 10000, exam: 2500, lab: 1200, sports: 500 },
    { id: 'fs_9',    classId: 'cls_9',    tuition: 9500,  admission: 12000, exam: 3000, lab: 1500, sports: 500 },
    { id: 'fs_10',   classId: 'cls_10',   tuition: 10500, admission: 12000, exam: 3500, lab: 1500, sports: 500 },
  ];

  // ─── users ──────────────────────────────────────────────────────────────────
  const users = [
    {
      id             : 'usr_admin',
      name           : 'ADMIN',
      email          : 'admin@ghsgujrat.edu.pk',
      role           : USER_ROLES.ADMIN,
      passwordHash   : bcrypt.hashSync('Admin@123', 10),
      status         : 'Active',
      createdAt      : '01-04-2026',
      phone          : '+92-300-5504120',
      lastLogin      : nowTs,
    },
    {
      id             : 'usr_principal',
      name           : 'Prof. Samina Kausar',
      email          : 'principal@ghsgujrat.edu.pk',
      role           : USER_ROLES.PRINCIPAL,
      passwordHash   : bcrypt.hashSync('Principal@123', 10),
      status         : 'Active',
      createdAt      : '01-04-2026',
      staffId        : 'stf_01',
      phone          : '+92-321-5123490',
      lastLogin      : nowTs,
    },
    {
      id             : 'usr_office',
      name           : 'Faisal Mehmood',
      email          : 'office@ghsgujrat.edu.pk',
      role           : USER_ROLES.STAFF,
      passwordHash   : bcrypt.hashSync('Office@123', 10),
      status         : 'Active',
      createdAt      : '01-04-2026',
      staffId        : 'stf_06',
      phone          : '+92-333-5901122',
      lastLogin      : nowTs,
    },
    {
      id               : 'usr_teacher1',
      name             : 'Mr. Tariq Aziz Raja',
      email            : 'tariq.raja@ghsgujrat.edu.pk',
      role             : USER_ROLES.TEACHER,
      passwordHash     : bcrypt.hashSync('Teacher@123', 10),
      status           : 'Active',
      createdAt        : '01-04-2026',
      staffId          : 'stf_02',
      assignedClasses  : ['cls_9', 'cls_10'],
      assignedSubjects : ['sub_phy', 'sub_math'],
      phone            : '+92-301-5521987',
      lastLogin        : nowTs,
    },
    {
      id               : 'usr_teacher2',
      name             : 'Ms. Nadia Hussain',
      email            : 'nadia.hussain@ghsgujrat.edu.pk',
      role             : USER_ROLES.TEACHER,
      passwordHash     : bcrypt.hashSync('Teacher@123', 10),
      status           : 'Active',
      createdAt        : '01-04-2026',
      staffId          : 'stf_03',
      assignedClasses  : ['cls_9', 'cls_10'],
      assignedSubjects : ['sub_che'],
      phone            : '+92-333-7712345',
      lastLogin        : nowTs,
    },
    {
      id               : 'usr_teacher3',
      name             : 'Mr. Asim Raza',
      email            : 'asim.raza@ghsgujrat.edu.pk',
      role             : USER_ROLES.TEACHER,
      passwordHash     : bcrypt.hashSync('Teacher@123', 10),
      status           : 'Active',
      createdAt        : '01-04-2026',
      staffId          : 'stf_04',
      assignedClasses  : ['cls_9', 'cls_10'],
      assignedSubjects : ['sub_bio'],
      phone            : '+92-345-9901234',
      lastLogin        : nowTs,
    },
  ];

  // ─── staff ──────────────────────────────────────────────────────────────────
  const staff = [
    {
      id               : 'stf_01',
      employeeCode     : 'EMP-001',
      name             : 'Prof. Samina Kausar',
      fatherName       : 'Prof. Abdul Kausar',
      cnic             : '37405-2219834-2',
      phone            : '+92-321-5123490',
      secondaryPhone   : '',
      email            : 'principal@ghsgujrat.edu.pk',
      gender           : 'female',
      dob              : '1975-03-15',
      age              : calcAge('1975-03-15'),
      designation      : 'Principal',
      department       : 'Administration',
      isTeacher        : false,
      qualification    : 'M.Phil. Education',
      joiningDate      : '2015-04-01',
      basicSalary      : 140000,
      allowances       : 20000,
      province         : 'Punjab',
      address          : 'House 12, Street 5, Model Town, Gujrat',
      photoUrl         : '',
      documents        : [],
      assignedClasses  : [],
      assignedSubjects : [],
      status           : 'Active',
    },
    {
      id               : 'stf_02',
      employeeCode     : 'EMP-002',
      name             : 'Mr. Tariq Aziz Raja',
      fatherName       : 'Mr. Aziz Raja',
      cnic             : '37405-8834123-1',
      phone            : '+92-301-5521987',
      secondaryPhone   : '',
      email            : 'tariq.raja@ghsgujrat.edu.pk',
      gender           : 'male',
      dob              : '1982-07-20',
      age              : calcAge('1982-07-20'),
      designation      : 'Senior Physics & Math Teacher',
      department       : 'Science',
      isTeacher        : true,
      qualification    : 'M.Sc. Physics',
      joiningDate      : '2018-08-01',
      basicSalary      : 75000,
      allowances       : 10000,
      province         : 'Punjab',
      address          : 'House 7, Saeed Colony, Gujrat',
      photoUrl         : '',
      documents        : [],
      assignedClasses  : ['cls_9', 'cls_10'],
      assignedSubjects : ['sub_phy', 'sub_math'],
      status           : 'Active',
    },
    {
      id               : 'stf_03',
      employeeCode     : 'EMP-003',
      name             : 'Ms. Nadia Hussain',
      fatherName       : 'Mr. Manzoor Hussain',
      cnic             : '37405-5512345-6',
      phone            : '+92-333-7712345',
      secondaryPhone   : '',
      email            : 'nadia.hussain@ghsgujrat.edu.pk',
      gender           : 'female',
      dob              : '1985-11-05',
      age              : calcAge('1985-11-05'),
      designation      : 'Chemistry Teacher',
      department       : 'Science',
      isTeacher        : true,
      qualification    : 'M.Sc. Chemistry',
      joiningDate      : '2019-04-01',
      basicSalary      : 65000,
      allowances       : 8000,
      province         : 'Punjab',
      address          : 'House 3, Gulshan Colony, Gujrat',
      photoUrl         : '',
      documents        : [],
      assignedClasses  : ['cls_9', 'cls_10'],
      assignedSubjects : ['sub_che'],
      status           : 'Active',
    },
    {
      id               : 'stf_04',
      employeeCode     : 'EMP-004',
      name             : 'Mr. Asim Raza',
      fatherName       : 'Mr. Ghulam Raza',
      cnic             : '37405-6623456-7',
      phone            : '+92-345-9901234',
      secondaryPhone   : '',
      email            : 'asim.raza@ghsgujrat.edu.pk',
      gender           : 'male',
      dob              : '1988-04-12',
      age              : calcAge('1988-04-12'),
      designation      : 'Biology Teacher',
      department       : 'Science',
      isTeacher        : true,
      qualification    : 'M.Sc. Biology',
      joiningDate      : '2020-04-01',
      basicSalary      : 60000,
      allowances       : 7000,
      province         : 'Punjab',
      address          : 'House 18, Iqbal Town, Gujrat',
      photoUrl         : '',
      documents        : [],
      assignedClasses  : ['cls_9', 'cls_10'],
      assignedSubjects : ['sub_bio'],
      status           : 'Active',
    },
    {
      id               : 'stf_05',
      employeeCode     : 'EMP-005',
      name             : 'Mrs. Ayesha Malik',
      fatherName       : 'Mr. Nasir Malik',
      cnic             : '37405-7734567-8',
      phone            : '+92-312-6612345',
      secondaryPhone   : '',
      email            : 'ayesha.malik@ghsgujrat.edu.pk',
      gender           : 'female',
      dob              : '1980-09-25',
      age              : calcAge('1980-09-25'),
      designation      : 'Urdu & Islamiyat Teacher',
      department       : 'Humanities',
      isTeacher        : true,
      qualification    : 'M.A. Urdu',
      joiningDate      : '2017-04-01',
      basicSalary      : 58000,
      allowances       : 6000,
      province         : 'Punjab',
      address          : 'House 9, Peoples Colony, Gujrat',
      photoUrl         : '',
      documents        : [],
      assignedClasses  : ['cls_6', 'cls_7', 'cls_8'],
      assignedSubjects : ['sub_urd', 'sub_isl'],
      status           : 'Active',
    },
    {
      id               : 'stf_06',
      employeeCode     : 'EMP-006',
      name             : 'Mr. Faisal Mehmood',
      fatherName       : 'Mr. Mehmood Akhtar',
      cnic             : '37405-9901234-5',
      phone            : '+92-333-5901122',
      secondaryPhone   : '',
      email            : 'office@ghsgujrat.edu.pk',
      gender           : 'male',
      dob              : '1990-02-14',
      age              : calcAge('1990-02-14'),
      designation      : 'Accounts & Office Coordinator',
      department       : 'Administration',
      isTeacher        : false,
      qualification    : 'B.Com',
      joiningDate      : '2021-01-15',
      basicSalary      : 48000,
      allowances       : 5000,
      province         : 'Punjab',
      address          : 'House 22, New City, Gujrat',
      photoUrl         : '',
      documents        : [],
      assignedClasses  : [],
      assignedSubjects : [],
      status           : 'Active',
    },
    {
      id               : 'stf_07',
      employeeCode     : 'EMP-007',
      name             : 'Mr. Zubair Ahmed',
      fatherName       : 'Mr. Shahid Ahmed',
      cnic             : '37405-1123456-9',
      phone            : '+92-311-5567890',
      secondaryPhone   : '',
      email            : 'zubair.ahmed@ghsgujrat.edu.pk',
      gender           : 'male',
      dob              : '1992-06-18',
      age              : calcAge('1992-06-18'),
      designation      : 'Peon / Naib Qasid',
      department       : 'Support',
      isTeacher        : false,
      qualification    : 'Matric',
      joiningDate      : '2022-03-01',
      basicSalary      : 25000,
      allowances       : 2000,
      province         : 'Punjab',
      address          : 'House 4, Street 2, Khiali Road, Gujrat',
      photoUrl         : '',
      documents        : [],
      assignedClasses  : [],
      assignedSubjects : [],
      status           : 'Active',
    },
    {
      id               : 'stf_08',
      employeeCode     : 'EMP-008',
      name             : 'Ms. Rabia Noor',
      fatherName       : 'Mr. Noor Ahmed',
      cnic             : '37405-2234567-0',
      phone            : '+92-320-4412345',
      secondaryPhone   : '',
      email            : 'rabia.noor@ghsgujrat.edu.pk',
      gender           : 'female',
      dob              : '1991-08-30',
      age              : calcAge('1991-08-30'),
      designation      : 'Computer Science Teacher',
      department       : 'IT',
      isTeacher        : true,
      qualification    : 'B.S. Computer Science',
      joiningDate      : '2023-04-01',
      basicSalary      : 55000,
      allowances       : 5000,
      province         : 'Punjab',
      address          : 'House 11, Raza Town, Gujrat',
      photoUrl         : '',
      documents        : [],
      assignedClasses  : ['cls_8', 'cls_9', 'cls_10'],
      assignedSubjects : ['sub_cs'],
      status           : 'Active',
    },
  ];

  // ─── students ───────────────────────────────────────────────────────────────
  const students = [
    {
      id: 'std_01', admissionNo: 'IPG-2026-001', name: 'Muhammad Daniyal Khan', gender: 'male',
      dateOfBirth: '2010-03-12', classId: 'cls_10', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Imran Khan', fatherCnic: '37405-1122334-5', motherName: 'Mrs. Sadia Imran',
      guardianName: 'Mr. Imran Khan', guardianRelation: 'Father', phone: '+92-301-7891234',
      alternatePhone: '', email: '', address: 'House 15, GT Road, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Punjab Public School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_02', admissionNo: 'IPG-2026-002', name: 'Mahnoor Fatima', gender: 'female',
      dateOfBirth: '2010-07-22', classId: 'cls_10', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Fateh Ali', fatherCnic: '37405-2233445-6', motherName: 'Mrs. Rukhsana Fateh',
      guardianName: 'Mr. Fateh Ali', guardianRelation: 'Father', phone: '+92-333-9012345',
      alternatePhone: '', email: '', address: 'House 8, Gulshan Colony, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'City Girls High School', monthlyDiscount: 1000,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_03', admissionNo: 'IPG-2026-003', name: 'Hamza Afridi', gender: 'male',
      dateOfBirth: '2011-01-05', classId: 'cls_9', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Aftab Afridi', fatherCnic: '37405-3344556-7', motherName: 'Mrs. Naseem Aftab',
      guardianName: 'Mr. Aftab Afridi', guardianRelation: 'Father', phone: '+92-312-5678901',
      alternatePhone: '', email: '', address: 'House 3, Syed Colony, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Federal Govt. School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_04', admissionNo: 'IPG-2026-004', name: 'Areeba Zainab', gender: 'female',
      dateOfBirth: '2011-05-18', classId: 'cls_9', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Zain ul Abidin', fatherCnic: '37405-4455667-8', motherName: 'Mrs. Shahida Zain',
      guardianName: 'Mr. Zain ul Abidin', guardianRelation: 'Father', phone: '+92-321-6789012',
      alternatePhone: '', email: '', address: 'House 21, Iqbal Park, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Al-Hira Girls School', monthlyDiscount: 1500,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_05', admissionNo: 'IPG-2026-005', name: 'Huzaifa Bin Tariq', gender: 'male',
      dateOfBirth: '2012-09-30', classId: 'cls_8', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Tariq Mahmood', fatherCnic: '37405-5566778-9', motherName: 'Mrs. Amna Tariq',
      guardianName: 'Mr. Tariq Mahmood', guardianRelation: 'Father', phone: '+92-345-7890123',
      alternatePhone: '', email: '', address: 'House 6, Muslim Town, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Beacon House School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_06', admissionNo: 'IPG-2026-006', name: 'Sana Mir', gender: 'female',
      dateOfBirth: '2013-02-14', classId: 'cls_7', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Hamid Mir', fatherCnic: '37405-6677889-0', motherName: 'Mrs. Farida Hamid',
      guardianName: 'Mr. Hamid Mir', guardianRelation: 'Father', phone: '+92-301-8901234',
      alternatePhone: '', email: '', address: 'House 33, Civil Lines, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'City Elementary School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_07', admissionNo: 'IPG-2026-007', name: 'Umer Farooq', gender: 'male',
      dateOfBirth: '2014-06-07', classId: 'cls_6', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Farooq Ahmed', fatherCnic: '37405-7788990-1', motherName: 'Mrs. Zubaida Farooq',
      guardianName: 'Mr. Farooq Ahmed', guardianRelation: 'Father', phone: '+92-333-9012345',
      alternatePhone: '', email: '', address: 'House 10, New City, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Primary Model School', monthlyDiscount: 500,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_08', admissionNo: 'IPG-2026-008', name: 'Laiba Noor', gender: 'female',
      dateOfBirth: '2015-11-20', classId: 'cls_5', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Noor ul Hasan', fatherCnic: '37405-8899001-2', motherName: 'Mrs. Hina Noor',
      guardianName: 'Mr. Noor ul Hasan', guardianRelation: 'Father', phone: '+92-312-0123456',
      alternatePhone: '', email: '', address: 'House 44, Allama Iqbal Town, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Primary Model School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_09', admissionNo: 'IPG-2026-009', name: 'Abdullah Shafiq', gender: 'male',
      dateOfBirth: '2017-04-25', classId: 'cls_3', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Shafiq ur Rahman', fatherCnic: '37405-9910112-3', motherName: 'Mrs. Maryam Shafiq',
      guardianName: 'Mr. Shafiq ur Rahman', guardianRelation: 'Father', phone: '+92-321-1234567',
      alternatePhone: '', email: '', address: 'House 55, Shaheen Colony, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'ABC Primary School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_10', admissionNo: 'IPG-2026-010', name: 'Amina Bibi', gender: 'female',
      dateOfBirth: '2018-08-10', classId: 'cls_2', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Bashir Ahmed', fatherCnic: '37405-0021223-4', motherName: 'Mrs. Khatoon Bashir',
      guardianName: 'Mr. Bashir Ahmed', guardianRelation: 'Father', phone: '+92-345-2345678',
      alternatePhone: '', email: '', address: 'House 2, Farooq Colony, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: '', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_11', admissionNo: 'IPG-2026-011', name: 'Zayan Ahmed', gender: 'male',
      dateOfBirth: '2022-01-15', classId: 'cls_pg', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Ahsan Ahmed', fatherCnic: '37405-1132334-5', motherName: 'Mrs. Sobia Ahsan',
      guardianName: 'Mr. Ahsan Ahmed', guardianRelation: 'Father', phone: '+92-301-3456789',
      alternatePhone: '', email: '', address: 'House 77, Model Town, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: '', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_12', admissionNo: 'IPG-2026-012', name: 'Hoorain Fatima', gender: 'female',
      dateOfBirth: '2021-05-20', classId: 'cls_nur', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Zeeshan Ali', fatherCnic: '37405-2243445-6', motherName: 'Mrs. Hina Zeeshan',
      guardianName: 'Mr. Zeeshan Ali', guardianRelation: 'Father', phone: '+92-333-4567890',
      alternatePhone: '', email: '', address: 'House 9, Canal Road, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: '', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_13', admissionNo: 'IPG-2026-013', name: 'Ayan Ali', gender: 'male',
      dateOfBirth: '2021-09-08', classId: 'cls_nur', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Ali Hassan', fatherCnic: '37405-3354556-7', motherName: 'Mrs. Nadia Ali',
      guardianName: 'Mr. Ali Hassan', guardianRelation: 'Father', phone: '+92-312-5678901',
      alternatePhone: '', email: '', address: 'House 14, Raza Park, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: '', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_14', admissionNo: 'IPG-2026-014', name: 'Inaya Malik', gender: 'female',
      dateOfBirth: '2020-03-30', classId: 'cls_prep', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Kamran Malik', fatherCnic: '37405-4465667-8', motherName: 'Mrs. Farzana Kamran',
      guardianName: 'Mr. Kamran Malik', guardianRelation: 'Father', phone: '+92-321-6789012',
      alternatePhone: '', email: '', address: 'House 5, Sikandar Town, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: '', monthlyDiscount: 500,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_15', admissionNo: 'IPG-2026-015', name: 'Rayyan Raza', gender: 'male',
      dateOfBirth: '2020-11-11', classId: 'cls_prep', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Javed Raza', fatherCnic: '37405-5576778-9', motherName: 'Mrs. Sumaira Javed',
      guardianName: 'Mr. Javed Raza', guardianRelation: 'Father', phone: '+92-345-7890123',
      alternatePhone: '', email: '', address: 'House 28, Officers Colony, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: '', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_16', admissionNo: 'IPG-2026-016', name: 'Eman Zahra', gender: 'female',
      dateOfBirth: '2019-07-04', classId: 'cls_1', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Zaigham Abbas', fatherCnic: '37405-6687889-0', motherName: 'Mrs. Tahira Zaigham',
      guardianName: 'Mr. Zaigham Abbas', guardianRelation: 'Father', phone: '+92-301-8901234',
      alternatePhone: '', email: '', address: 'House 32, Bilal Town, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: '', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_17', admissionNo: 'IPG-2026-017', name: 'Hamdan Qureshi', gender: 'male',
      dateOfBirth: '2019-02-18', classId: 'cls_1', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Zafar Qureshi', fatherCnic: '37405-7798990-1', motherName: 'Mrs. Lubna Zafar',
      guardianName: 'Mr. Zafar Qureshi', guardianRelation: 'Father', phone: '+92-333-9012345',
      alternatePhone: '', email: '', address: 'House 19, Ahmed Nagar, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: '', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_18', admissionNo: 'IPG-2026-018', name: 'Laiba Noor', gender: 'female',
      dateOfBirth: '2018-05-22', classId: 'cls_2', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Sajid Mehmood', fatherCnic: '37405-8809101-2', motherName: 'Mrs. Raheela Sajid',
      guardianName: 'Mr. Sajid Mehmood', guardianRelation: 'Father', phone: '+92-312-0123456',
      alternatePhone: '', email: '', address: 'House 61, GT Road, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: '', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_19', admissionNo: 'IPG-2026-019', name: 'Bilal Abbasi', gender: 'male',
      dateOfBirth: '2017-10-09', classId: 'cls_3', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Kashif Abbasi', fatherCnic: '37405-9910212-3', motherName: 'Mrs. Shaheen Kashif',
      guardianName: 'Mr. Kashif Abbasi', guardianRelation: 'Father', phone: '+92-321-1234567',
      alternatePhone: '', email: '', address: 'House 7, Zafarabad, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'City Primary School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_20', admissionNo: 'IPG-2026-020', name: 'Minahil Sheikh', gender: 'female',
      dateOfBirth: '2016-12-01', classId: 'cls_4', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Babar Sheikh', fatherCnic: '37405-0021323-4', motherName: 'Mrs. Ayesha Babar',
      guardianName: 'Mr. Babar Sheikh', guardianRelation: 'Father', phone: '+92-345-2345678',
      alternatePhone: '', email: '', address: 'House 48, Ravi Town, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Green Valley School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_21', admissionNo: 'IPG-2026-021', name: 'Saadullah Khan', gender: 'male',
      dateOfBirth: '2016-08-15', classId: 'cls_4', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Saeedullah Khan', fatherCnic: '37405-1132434-5', motherName: 'Mrs. Zarrin Saeed',
      guardianName: 'Mr. Saeedullah Khan', guardianRelation: 'Father', phone: '+92-301-3456789',
      alternatePhone: '', email: '', address: 'House 13, Dhamial Road, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Sunrise School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_22', admissionNo: 'IPG-2026-022', name: 'Alishba Javed', gender: 'female',
      dateOfBirth: '2015-04-28', classId: 'cls_5', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Javed Iqbal', fatherCnic: '37405-2243545-6', motherName: 'Mrs. Sana Javed',
      guardianName: 'Mr. Javed Iqbal', guardianRelation: 'Father', phone: '+92-333-4567890',
      alternatePhone: '', email: '', address: 'House 25, Chah Miran Road, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'City Elementary School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_23', admissionNo: 'IPG-2026-023', name: 'Talha Siddiqui', gender: 'male',
      dateOfBirth: '2014-01-11', classId: 'cls_6', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Ahmer Siddiqui', fatherCnic: '37405-3354656-7', motherName: 'Mrs. Nadia Ahmer',
      guardianName: 'Mr. Ahmer Siddiqui', guardianRelation: 'Father', phone: '+92-312-5678901',
      alternatePhone: '', email: '', address: 'House 36, Jinnah Town, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Gulshan Primary School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_24', admissionNo: 'IPG-2026-024', name: 'Hafsa Chaudhry', gender: 'female',
      dateOfBirth: '2013-07-19', classId: 'cls_7', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Chaudhry Naseem', fatherCnic: '37405-4465767-8', motherName: 'Mrs. Misbah Naseem',
      guardianName: 'Mr. Chaudhry Naseem', guardianRelation: 'Father', phone: '+92-321-6789012',
      alternatePhone: '', email: '', address: 'House 50, Shalimar Colony, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'City Middle School', monthlyDiscount: 500,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_25', admissionNo: 'IPG-2026-025', name: 'Umer Farooq', gender: 'male',
      dateOfBirth: '2012-11-26', classId: 'cls_8', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Farhan Iqbal', fatherCnic: '37405-5576878-9', motherName: 'Mrs. Qudsia Farhan',
      guardianName: 'Mr. Farhan Iqbal', guardianRelation: 'Father', phone: '+92-345-7890123',
      alternatePhone: '', email: '', address: 'House 17, Gulshan Park, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Punjab School System', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_26', admissionNo: 'IPG-2026-026', name: 'Zoya Nawaz', gender: 'female',
      dateOfBirth: '2011-03-03', classId: 'cls_9', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Nawaz Ahmad', fatherCnic: '37405-6687989-0', motherName: 'Mrs. Farhat Nawaz',
      guardianName: 'Mr. Nawaz Ahmad', guardianRelation: 'Father', phone: '+92-301-8901234',
      alternatePhone: '', email: '', address: 'House 42, Pak Colony, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Crescent Model School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_27', admissionNo: 'IPG-2026-027', name: 'Haris Mehmood', gender: 'male',
      dateOfBirth: '2010-09-14', classId: 'cls_10', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Mehmood Akhtar', fatherCnic: '37405-7798090-1', motherName: 'Mrs. Tahira Mehmood',
      guardianName: 'Mr. Mehmood Akhtar', guardianRelation: 'Father', phone: '+92-333-9012345',
      alternatePhone: '', email: '', address: 'House 29, State Bank Colony, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Punjab Govt. School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_28', admissionNo: 'IPG-2026-028', name: 'Fatima Zaheer', gender: 'female',
      dateOfBirth: '2010-05-07', classId: 'cls_10', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Zaheer ud Din', fatherCnic: '37405-8809101-2', motherName: 'Mrs. Samia Zaheer',
      guardianName: 'Mr. Zaheer ud Din', guardianRelation: 'Father', phone: '+92-312-0123456',
      alternatePhone: '', email: '', address: 'House 11, Tariq Road, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Divisional Public School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_29', admissionNo: 'IPG-2026-029', name: 'Shaheer Butt', gender: 'male',
      dateOfBirth: '2011-07-25', classId: 'cls_9', section: 'B', admissionDate: '2026-04-01',
      fatherName: 'Mr. Butt Shahzad', fatherCnic: '37405-9910212-3', motherName: 'Mrs. Rukhsana Butt',
      guardianName: 'Mr. Butt Shahzad', guardianRelation: 'Father', phone: '+92-321-1234567',
      alternatePhone: '', email: '', address: 'House 66, Madina Colony, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'Science Model School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
    {
      id: 'std_30', admissionNo: 'IPG-2026-030', name: 'Rida Hussain', gender: 'female',
      dateOfBirth: '2012-12-17', classId: 'cls_8', section: 'A', admissionDate: '2026-04-01',
      fatherName: 'Mr. Hussain Nawaz', fatherCnic: '37405-0021323-4', motherName: 'Mrs. Shahina Hussain',
      guardianName: 'Mr. Hussain Nawaz', guardianRelation: 'Father', phone: '+92-345-2345678',
      alternatePhone: '', email: '', address: 'House 38, Khurram Colony, Gujrat', city: 'Gujrat',
      province: 'Punjab', previousSchool: 'The City School', monthlyDiscount: 0,
      photoUrl: '', documents: [], status: 'Active', sessionId: 'sess_2026_27',
      graduatedSessionId: null, transferReason: null,
    },
  ];

  // ─── attendance (staff — last 5 working days) ────────────────────────────────
  // d0 = today, d1 = 1 day ago, d2 = 2, d3 = 3, d4 = 4
  function prevWorkday(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() - offsetDays);
    return d.toISOString().slice(0, 10);
  }
  const days = [
    prevWorkday(0),
    prevWorkday(1),
    prevWorkday(2),
    prevWorkday(3),
    prevWorkday(4),
  ];

  const attendance = [];
  const staffIds = ['stf_01','stf_02','stf_03','stf_04','stf_05','stf_06','stf_07','stf_08'];

  for (const sid of staffIds) {
    for (let di = 0; di < 5; di++) {
      let status  = 'Present';
      let inTime  = '08:05';
      let remarks = '';

      if (sid === 'stf_07' && di === 2) { status = 'Absent'; inTime = ''; }
      if (sid === 'stf_03' && di === 1) { status = 'Late'; inTime = '08:35'; remarks = 'Traffic delay'; }

      attendance.push({
        id      : `att_${sid}_d${di}`,
        staffId : sid,
        date    : days[di],
        type    : 'staff',
        status,
        inTime,
        outTime : status === 'Absent' ? '' : '14:00',
        remarks,
      });
    }
  }

  // ─── studentAttendance ──────────────────────────────────────────────────────
  const studentAttendance = [];
  const absentToday = new Set(['std_11', 'std_12', 'std_21']);
  const lateToday   = new Set(['std_14', 'std_18']);

  for (let i = 1; i <= 30; i++) {
    const stdId = `std_${String(i).padStart(2, '0')}`;
    // today
    let statusToday = 'Present';
    if (absentToday.has(stdId)) statusToday = 'Absent';
    else if (lateToday.has(stdId)) statusToday = 'Late';
    studentAttendance.push({
      id        : `sa_${stdId}_d0`,
      studentId : stdId,
      date      : today,
      status    : statusToday,
      inTime    : statusToday === 'Absent' ? '' : (statusToday === 'Late' ? '08:22' : '08:05'),
      remarks   : '',
    });
    // yesterday — all present
    studentAttendance.push({
      id        : `sa_${stdId}_d1`,
      studentId : stdId,
      date      : days[1],
      status    : 'Present',
      inTime    : '08:05',
      remarks   : '',
    });
  }

  // ─── fee invoice helpers ─────────────────────────────────────────────────────
  // map studentId → { classId, monthlyDiscount }
  const stdMap = {};
  for (const s of students) {
    stdMap[s.id] = { classId: s.classId, discount: s.monthlyDiscount };
  }
  // feeStructure by classId
  const fsMap = {};
  for (const fs of feeStructures) fsMap[fs.classId] = fs;

  // classes whose lab fee > 0
  function hasLab(classId) {
    return fsMap[classId] && fsMap[classId].lab > 0;
  }

  function buildInvoiceItems(classId) {
    const fs = fsMap[classId];
    const items = [{ title: 'Monthly Tuition Fee', amount: fs.tuition }];
    if (fs.lab > 0) items.push({ title: 'Lab Fee', amount: fs.lab });
    return items;
  }

  const feeInvoices  = [];
  const feePayments  = [];
  const methods      = ['Cash', 'Bank Transfer', 'JazzCash'];

  let invSeq  = 2001;
  let paySeq  = 7001;
  let payIdx  = 1;

  // ── previous month invoices ──
  for (let i = 1; i <= 30; i++) {
    const stdId  = `std_${String(i).padStart(2, '0')}`;
    const info   = stdMap[stdId];
    const items  = buildInvoiceItems(info.classId);
    const gross  = items.reduce((s, it) => s + it.amount, 0);
    const disc   = info.discount;
    const total  = gross - disc;

    let status, paidAmount, balance;
    if (i <= 20) {
      status = 'Paid'; paidAmount = total; balance = 0;
    } else if (i <= 25) {
      paidAmount = Math.round(total / 2);
      status = 'Partial'; balance = total - paidAmount;
    } else {
      status = 'Unpaid'; paidAmount = 0; balance = total;
    }

    feeInvoices.push({
      id            : `inv_prev_${String(i).padStart(2, '0')}`,
      invoiceNo     : `INV-2026-${invSeq}`,
      studentId     : stdId,
      classId       : info.classId,
      month         : prevMonth,
      sessionId     : 'sess_2026_27',
      items,
      grossAmount   : gross,
      discount      : disc,
      arrears       : 0,
      totalAmount   : total,
      paidAmount,
      balance,
      status,
      dueDate       : `${prevMonth}-10`,
      createdAt     : `${prevMonth}-01`,
      autoGenerated : false,
    });
    invSeq++;

    // payments for std_01..std_25
    if (i <= 20) {
      feePayments.push({
        id          : `pay_${String(payIdx).padStart(2, '0')}`,
        receiptNo   : `RCP-2026-${paySeq}`,
        invoiceId   : `inv_prev_${String(i).padStart(2, '0')}`,
        studentId   : stdId,
        amount      : total,
        method      : methods[(payIdx - 1) % 3],
        referenceNo : '',
        paymentDate : `${prevMonth}-05`,
        receivedBy  : 'usr_office',
        type        : 'Payment',
        notes       : '',
        createdAt   : nowTs,
      });
      paySeq++; payIdx++;
    } else if (i <= 25) {
      feePayments.push({
        id          : `pay_${String(payIdx).padStart(2, '0')}`,
        receiptNo   : `RCP-2026-${paySeq}`,
        invoiceId   : `inv_prev_${String(i).padStart(2, '0')}`,
        studentId   : stdId,
        amount      : paidAmount,
        method      : methods[(payIdx - 1) % 3],
        referenceNo : '',
        paymentDate : `${prevMonth}-05`,
        receivedBy  : 'usr_office',
        type        : 'Payment',
        notes       : '',
        createdAt   : nowTs,
      });
      paySeq++; payIdx++;
    }
  }

  // ── current month invoices ──
  // std_26..std_30 carry arrears = their previous month totalAmount
  const prevInvByStd = {};
  for (const inv of feeInvoices) {
    if (inv.month === prevMonth) prevInvByStd[inv.studentId] = inv.totalAmount;
  }

  for (let i = 1; i <= 30; i++) {
    const stdId  = `std_${String(i).padStart(2, '0')}`;
    const info   = stdMap[stdId];
    const items  = buildInvoiceItems(info.classId);
    const gross  = items.reduce((s, it) => s + it.amount, 0);
    const disc   = info.discount;
    const arrears = (i >= 26) ? (prevInvByStd[stdId] || 0) : 0;
    const total  = gross - disc + arrears;

    feeInvoices.push({
      id            : `inv_curr_${String(i).padStart(2, '0')}`,
      invoiceNo     : `INV-2026-${invSeq}`,
      studentId     : stdId,
      classId       : info.classId,
      month,
      sessionId     : 'sess_2026_27',
      items,
      grossAmount   : gross,
      discount      : disc,
      arrears,
      totalAmount   : total,
      paidAmount    : 0,
      balance       : total,
      status        : 'Unpaid',
      dueDate       : `${month}-10`,
      createdAt     : `${month}-01`,
      autoGenerated : false,
    });
    invSeq++;
  }

  // ─── finance ─────────────────────────────────────────────────────────────────
  const finance = {
    expenseCategories: ['Utilities', 'Maintenance', 'Salaries', 'Supplies', 'Events', 'Other'],

    expenses: [
      {
        id: 'exp_01', category: 'Utilities', title: 'Electricity Bill – April 2026',
        amount: 15000, method: 'Cash', date: `${month}-03`, vendor: 'WAPDA',
        status: 'Approved', approvedBy: 'usr_admin', createdBy: 'usr_office', notes: '',
      },
      {
        id: 'exp_02', category: 'Maintenance', title: 'Whiteboard Replacement',
        amount: 8500, method: 'Bank Transfer', date: `${month}-05`, vendor: 'Al-Madina Stationers',
        status: 'Approved', approvedBy: 'usr_admin', createdBy: 'usr_office', notes: '',
      },
      {
        id: 'exp_03', category: 'Supplies', title: 'Chalk & Stationary Stock',
        amount: 3200, method: 'Cash', date: `${month}-07`, vendor: 'City Stationers',
        status: 'Approved', approvedBy: 'usr_principal', createdBy: 'usr_office', notes: '',
      },
      {
        id: 'exp_04', category: 'Events', title: 'Annual Sports Day Expenses',
        amount: 25000, method: 'Bank Transfer', date: `${month}-10`, vendor: 'Various',
        status: 'Pending', approvedBy: null, createdBy: 'usr_office', notes: '',
      },
      {
        id: 'exp_05', category: 'Maintenance', title: 'Ceiling Fan Repair – Room 5',
        amount: 2500, method: 'Cash', date: `${month}-12`, vendor: 'Rashid Electric',
        status: 'Approved', approvedBy: 'usr_admin', createdBy: 'usr_office', notes: '',
      },
      {
        id: 'exp_06', category: 'Utilities', title: 'Internet Bill – May 2026',
        amount: 4500, method: 'JazzCash', date: `${month}-01`, vendor: 'PTCL',
        status: 'Pending', approvedBy: null, createdBy: 'usr_office', notes: '',
      },
      {
        id: 'exp_07', category: 'Salaries', title: 'Advance Salary – Zubair Ahmed',
        amount: 10000, method: 'Cash', date: `${prevMonth}-28`, vendor: '',
        status: 'Approved', approvedBy: 'usr_admin', createdBy: 'usr_office', notes: '',
      },
      {
        id: 'exp_08', category: 'Supplies', title: 'Lab Chemicals – Chemistry Dept',
        amount: 12000, method: 'Bank Transfer', date: `${prevMonth}-20`, vendor: 'Pak Scientific',
        status: 'Approved', approvedBy: 'usr_principal', createdBy: 'usr_office', notes: '',
      },
    ],

    incomes: [
      {
        id: 'inc_01', category: 'Admission Fee', title: 'New Admissions – April 2026',
        amount: 85000, method: 'Bank Transfer', date: `${month}-05`,
        receivedFrom: 'Various Parents', recordedBy: 'usr_office', notes: '',
      },
      {
        id: 'inc_02', category: 'Donation', title: 'Alumni Donation – Library Fund',
        amount: 50000, method: 'Bank Transfer', date: `${month}-08`,
        receivedFrom: 'Mr. Khalid Alumni', recordedBy: 'usr_office', notes: '',
      },
      {
        id: 'inc_03', category: 'Exam Fee', title: 'Annual Exam Registration Fee',
        amount: 30000, method: 'Cash', date: `${prevMonth}-25`,
        receivedFrom: 'Students', recordedBy: 'usr_office', notes: '',
      },
      {
        id: 'inc_04', category: 'Other Income', title: 'School Van Charges – April',
        amount: 18000, method: 'Cash', date: `${month}-10`,
        receivedFrom: 'Parents', recordedBy: 'usr_office', notes: '',
      },
      {
        id: 'inc_05', category: 'Canteen Income', title: 'Monthly Canteen Revenue',
        amount: 12500, method: 'Cash', date: `${prevMonth}-30`,
        receivedFrom: 'School Canteen', recordedBy: 'usr_office', notes: '',
      },
    ],

    budgets: [
      { id: 'bdg_01', month, category: 'Utilities',    allocated: 25000  },
      { id: 'bdg_02', month, category: 'Maintenance',  allocated: 15000  },
      { id: 'bdg_03', month, category: 'Salaries',     allocated: 600000 },
      { id: 'bdg_04', month, category: 'Supplies',     allocated: 10000  },
      { id: 'bdg_05', month, category: 'Events',       allocated: 30000  },
      { id: 'bdg_06', month, category: 'Other',        allocated: 20000  },
    ],
  };

  // ─── examinations ────────────────────────────────────────────────────────────
  const examinations = [
    {
      id        : 'exm_01',
      title     : 'Mid-Term Examination 2026',
      classId   : 'cls_10',
      sessionId : 'sess_2026_27',
      sections  : ['A', 'B'],
      startDate : `${month}-15`,
      endDate   : `${month}-20`,
      published : true,
      publishedBy: 'usr_admin',
      subjects  : [
        { subjectId: 'sub_eng',  maxMarks: 100, passingMarks: 40, examDate: `${month}-15`, startTime: '09:00', endTime: '12:00', room: 'Hall A' },
        { subjectId: 'sub_math', maxMarks: 100, passingMarks: 40, examDate: `${month}-16`, startTime: '09:00', endTime: '12:00', room: 'Hall A' },
        { subjectId: 'sub_phy',  maxMarks: 75,  passingMarks: 30, examDate: `${month}-17`, startTime: '09:00', endTime: '11:00', room: 'Hall B' },
        { subjectId: 'sub_che',  maxMarks: 75,  passingMarks: 30, examDate: `${month}-18`, startTime: '09:00', endTime: '11:00', room: 'Hall B' },
        { subjectId: 'sub_bio',  maxMarks: 75,  passingMarks: 30, examDate: `${month}-19`, startTime: '09:00', endTime: '11:00', room: 'Hall C' },
        { subjectId: 'sub_urd',  maxMarks: 100, passingMarks: 40, examDate: `${month}-20`, startTime: '09:00', endTime: '12:00', room: 'Hall A' },
      ],
    },
    {
      id        : 'exm_02',
      title     : 'Monthly Test – Class 9',
      classId   : 'cls_9',
      sessionId : 'sess_2026_27',
      sections  : ['A', 'B'],
      startDate : `${month}-22`,
      endDate   : `${month}-24`,
      published : false,
      publishedBy: null,
      subjects  : [
        { subjectId: 'sub_math', maxMarks: 50, passingMarks: 20, examDate: `${month}-22`, startTime: '10:00', endTime: '11:30', room: 'Room 3' },
        { subjectId: 'sub_phy',  maxMarks: 50, passingMarks: 20, examDate: `${month}-23`, startTime: '10:00', endTime: '11:30', room: 'Room 3' },
        { subjectId: 'sub_che',  maxMarks: 50, passingMarks: 20, examDate: `${month}-24`, startTime: '10:00', endTime: '11:30', room: 'Room 3' },
      ],
    },
  ];

  // ─── examMarks ───────────────────────────────────────────────────────────────
  const submittedAt = new Date().toISOString();

  const examMarks = [
    // exm_01 — Class 10 students
    // std_01
    { id:'mrk_exm01_std01_eng',  examId:'exm_01', studentId:'std_01', subjectId:'sub_eng',  obtainedMarks:78, maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_admin',    updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std01_math', examId:'exm_01', studentId:'std_01', subjectId:'sub_math', obtainedMarks:85, maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std01_phy',  examId:'exm_01', studentId:'std_01', subjectId:'sub_phy',  obtainedMarks:62, maxMarks:75,  grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std01_che',  examId:'exm_01', studentId:'std_01', subjectId:'sub_che',  obtainedMarks:58, maxMarks:75,  grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher2', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std01_bio',  examId:'exm_01', studentId:'std_01', subjectId:'sub_bio',  obtainedMarks:70, maxMarks:75,  grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher3', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std01_urd',  examId:'exm_01', studentId:'std_01', subjectId:'sub_urd',  obtainedMarks:82, maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_admin',    updatedBy:null, unlockedUntil:null },
    // std_02
    { id:'mrk_exm01_std02_eng',  examId:'exm_01', studentId:'std_02', subjectId:'sub_eng',  obtainedMarks:91, maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_admin',    updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std02_math', examId:'exm_01', studentId:'std_02', subjectId:'sub_math', obtainedMarks:88, maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std02_phy',  examId:'exm_01', studentId:'std_02', subjectId:'sub_phy',  obtainedMarks:70, maxMarks:75,  grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std02_che',  examId:'exm_01', studentId:'std_02', subjectId:'sub_che',  obtainedMarks:65, maxMarks:75,  grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher2', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std02_bio',  examId:'exm_01', studentId:'std_02', subjectId:'sub_bio',  obtainedMarks:72, maxMarks:75,  grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher3', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std02_urd',  examId:'exm_01', studentId:'std_02', subjectId:'sub_urd',  obtainedMarks:90, maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_admin',    updatedBy:null, unlockedUntil:null },
    // std_27
    { id:'mrk_exm01_std27_eng',  examId:'exm_01', studentId:'std_27', subjectId:'sub_eng',  obtainedMarks:65, maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_admin',    updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std27_math', examId:'exm_01', studentId:'std_27', subjectId:'sub_math', obtainedMarks:72, maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std27_phy',  examId:'exm_01', studentId:'std_27', subjectId:'sub_phy',  obtainedMarks:55, maxMarks:75,  grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std27_che',  examId:'exm_01', studentId:'std_27', subjectId:'sub_che',  obtainedMarks:50, maxMarks:75,  grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher2', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std27_bio',  examId:'exm_01', studentId:'std_27', subjectId:'sub_bio',  obtainedMarks:60, maxMarks:75,  grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher3', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std27_urd',  examId:'exm_01', studentId:'std_27', subjectId:'sub_urd',  obtainedMarks:71, maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_admin',    updatedBy:null, unlockedUntil:null },
    // std_28
    { id:'mrk_exm01_std28_eng',  examId:'exm_01', studentId:'std_28', subjectId:'sub_eng',  obtainedMarks:45,  maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_admin',    updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std28_math', examId:'exm_01', studentId:'std_28', subjectId:'sub_math', obtainedMarks:38,  maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std28_phy',  examId:'exm_01', studentId:'std_28', subjectId:'sub_phy',  obtainedMarks:30,  maxMarks:75,  grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std28_che',  examId:'exm_01', studentId:'std_28', subjectId:'sub_che',  obtainedMarks:0,   maxMarks:75,  grade:'', remarks:'', isAbsent:true,  submittedAt, submittedBy:'usr_teacher2', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std28_bio',  examId:'exm_01', studentId:'std_28', subjectId:'sub_bio',  obtainedMarks:35,  maxMarks:75,  grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher3', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm01_std28_urd',  examId:'exm_01', studentId:'std_28', subjectId:'sub_urd',  obtainedMarks:52,  maxMarks:100, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_admin',    updatedBy:null, unlockedUntil:null },

    // exm_02 — Class 9 students
    // std_03
    { id:'mrk_exm02_std03_math', examId:'exm_02', studentId:'std_03', subjectId:'sub_math', obtainedMarks:42, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm02_std03_phy',  examId:'exm_02', studentId:'std_03', subjectId:'sub_phy',  obtainedMarks:38, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm02_std03_che',  examId:'exm_02', studentId:'std_03', subjectId:'sub_che',  obtainedMarks:40, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher2', updatedBy:null, unlockedUntil:null },
    // std_04
    { id:'mrk_exm02_std04_math', examId:'exm_02', studentId:'std_04', subjectId:'sub_math', obtainedMarks:48, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm02_std04_phy',  examId:'exm_02', studentId:'std_04', subjectId:'sub_phy',  obtainedMarks:45, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm02_std04_che',  examId:'exm_02', studentId:'std_04', subjectId:'sub_che',  obtainedMarks:44, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher2', updatedBy:null, unlockedUntil:null },
    // std_26
    { id:'mrk_exm02_std26_math', examId:'exm_02', studentId:'std_26', subjectId:'sub_math', obtainedMarks:35, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm02_std26_phy',  examId:'exm_02', studentId:'std_26', subjectId:'sub_phy',  obtainedMarks:30, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm02_std26_che',  examId:'exm_02', studentId:'std_26', subjectId:'sub_che',  obtainedMarks:28, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher2', updatedBy:null, unlockedUntil:null },
    // std_29
    { id:'mrk_exm02_std29_math', examId:'exm_02', studentId:'std_29', subjectId:'sub_math', obtainedMarks:40, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm02_std29_phy',  examId:'exm_02', studentId:'std_29', subjectId:'sub_phy',  obtainedMarks:35, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher1', updatedBy:null, unlockedUntil:null },
    { id:'mrk_exm02_std29_che',  examId:'exm_02', studentId:'std_29', subjectId:'sub_che',  obtainedMarks:32, maxMarks:50, grade:'', remarks:'', isAbsent:false, submittedAt, submittedBy:'usr_teacher2', updatedBy:null, unlockedUntil:null },
  ];

  // ─── timetable ───────────────────────────────────────────────────────────────
  // cls_9 Section A — Monday through Friday, 6 teaching periods per day
  // Period time slots (non-break):
  // P1 08:00-08:45, P2 08:45-09:30, P3 09:30-10:15, P4 10:30-11:15, P5 11:15-12:00, P6 12:00-12:45
  const periodSlots = [
    { period:1, startTime:'08:00', endTime:'08:45' },
    { period:2, startTime:'08:45', endTime:'09:30' },
    { period:3, startTime:'09:30', endTime:'10:15' },
    { period:4, startTime:'10:30', endTime:'11:15' },
    { period:5, startTime:'11:15', endTime:'12:00' },
    { period:6, startTime:'12:00', endTime:'12:45' },
  ];

  // cls_9 Section A schedule: each day cycles subjects
  // Monday:    P1=Math, P2=Physics, P3=English, P4=Urdu, P5=Chemistry, P6=Biology
  // Tuesday:   P1=Biology, P2=Math, P3=Urdu, P4=Physics, P5=CS, P6=Islamiyat
  // Wednesday: P1=Chemistry, P2=English, P3=Math, P4=CS, P5=Physics, P6=Urdu
  // Thursday:  P1=Urdu, P2=Chemistry, P3=Biology, P4=Math, P5=English, P6=Physics
  // Friday:    P1=Physics, P2=Urdu, P3=Chemistry, P4=Biology, P5=Math, P6=CS

  const cls9A_schedule = {
    Monday   : ['sub_math','sub_phy','sub_eng','sub_urd','sub_che','sub_bio'],
    Tuesday  : ['sub_bio','sub_math','sub_urd','sub_phy','sub_cs','sub_isl'],
    Wednesday: ['sub_che','sub_eng','sub_math','sub_cs','sub_phy','sub_urd'],
    Thursday : ['sub_urd','sub_che','sub_bio','sub_math','sub_eng','sub_phy'],
    Friday   : ['sub_phy','sub_urd','sub_che','sub_bio','sub_math','sub_cs'],
  };

  const subjectTeacher9 = {
    sub_math : 'stf_02',
    sub_phy  : 'stf_02',
    sub_che  : 'stf_03',
    sub_bio  : 'stf_04',
    sub_cs   : 'stf_08',
    sub_urd  : 'stf_05',
    sub_isl  : 'stf_05',
    sub_eng  : 'stf_05',
  };

  const timetable = [];

  for (const [day, subs] of Object.entries(cls9A_schedule)) {
    for (let pi = 0; pi < 6; pi++) {
      const subId   = subs[pi];
      const slot    = periodSlots[pi];
      const dayKey  = day.slice(0, 3).toLowerCase();
      timetable.push({
        id        : `tt_9a_${dayKey}_${slot.period}`,
        classId   : 'cls_9',
        section   : 'A',
        day,
        period    : slot.period,
        subjectId : subId,
        teacherId : subjectTeacher9[subId] || 'stf_05',
        startTime : slot.startTime,
        endTime   : slot.endTime,
        room      : 'Room 3',
      });
    }
  }

  // cls_10 Section B — a few representative slots (Monday, Tuesday, Wednesday)
  const cls10B_schedule = {
    Monday   : ['sub_math','sub_phy','sub_eng','sub_che','sub_bio','sub_urd'],
    Tuesday  : ['sub_phy','sub_math','sub_urd','sub_bio','sub_cs','sub_eng'],
    Wednesday: ['sub_che','sub_bio','sub_math','sub_eng','sub_phy','sub_urd'],
  };

  const subjectTeacher10 = {
    sub_math : 'stf_02',
    sub_phy  : 'stf_02',
    sub_che  : 'stf_03',
    sub_bio  : 'stf_04',
    sub_cs   : 'stf_08',
    sub_urd  : 'stf_05',
    sub_eng  : 'stf_05',
  };

  for (const [day, subs] of Object.entries(cls10B_schedule)) {
    for (let pi = 0; pi < 6; pi++) {
      const subId  = subs[pi];
      const slot   = periodSlots[pi];
      const dayKey = day.slice(0, 3).toLowerCase();
      timetable.push({
        id        : `tt_10b_${dayKey}_${slot.period}`,
        classId   : 'cls_10',
        section   : 'B',
        day,
        period    : slot.period,
        subjectId : subId,
        teacherId : subjectTeacher10[subId] || 'stf_05',
        startTime : slot.startTime,
        endTime   : slot.endTime,
        room      : 'Room 4',
      });
    }
  }

  // ─── events ──────────────────────────────────────────────────────────────────
  const events = [
    {
      id: 'evt_01', title: 'Annual Sports Day', type: 'Sports Day',
      date: `${month}-25`, endDate: `${month}-25`, location: 'School Ground',
      budget: 25000, description: 'Annual inter-class sports competition', createdBy: 'usr_admin', createdAt: nowTs,
    },
    {
      id: 'evt_02', title: 'Independence Day Ceremony', type: 'Event',
      date: '2026-08-14', endDate: '2026-08-14', location: 'School Hall',
      budget: 5000, description: 'Celebrating Pakistan\'s Independence Day', createdBy: 'usr_admin', createdAt: nowTs,
    },
    {
      id: 'evt_03', title: 'Parent-Teacher Meeting', type: 'Meeting',
      date: `${month}-28`, endDate: `${month}-28`, location: 'Class Rooms',
      budget: 0, description: 'Monthly PTM for all classes', createdBy: 'usr_principal', createdAt: nowTs,
    },
    {
      id: 'evt_04', title: 'Eid ul Adha Holiday', type: 'Holiday',
      date: '2026-06-07', endDate: '2026-06-12', location: 'School',
      budget: 0, description: 'School closed for Eid ul Adha holidays', createdBy: 'usr_admin', createdAt: nowTs,
    },
    {
      id: 'evt_05', title: 'Science Exhibition', type: 'Event',
      date: `${month}-20`, endDate: `${month}-20`, location: 'School Hall',
      budget: 10000, description: 'Annual science project exhibition for Class 8-10', createdBy: 'usr_principal', createdAt: nowTs,
    },
    {
      id: 'evt_06', title: 'Educational Trip – Lahore Museum', type: 'Trip',
      date: `${month}-22`, endDate: `${month}-22`, location: 'Lahore',
      budget: 15000, description: 'Educational trip for Class 9 and 10 students', createdBy: 'usr_admin', createdAt: nowTs,
    },
  ];

  // ─── messages ────────────────────────────────────────────────────────────────
  const messages = [
    { id:'msg_01', channel:'announcements', senderId:'usr_principal', senderName:'Prof. Samina Kausar', senderRole:'Principal',    text:'Annual Sports Day will be held on 25th. All staff and students must participate.',                                   attachment:null, timestamp:nowTs, createdAt:new Date().toISOString() },
    { id:'msg_02', channel:'general',       senderId:'usr_office',    senderName:'Faisal Mehmood',       senderRole:'Office Staff', text:'Fee challan for the current month is now available. Please collect from the office.',                              attachment:null, timestamp:nowTs, createdAt:new Date().toISOString() },
    { id:'msg_03', channel:'teachers',      senderId:'usr_principal', senderName:'Prof. Samina Kausar', senderRole:'Principal',    text:'Staff meeting tomorrow at 2:00 PM in the Principal office. Attendance is mandatory.',                              attachment:null, timestamp:nowTs, createdAt:new Date().toISOString() },
    { id:'msg_04', channel:'general',       senderId:'usr_teacher1',  senderName:'Mr. Tariq Aziz Raja', senderRole:'Teacher',      text:'Class 9 and 10 Physics practical exam schedule has been posted on the notice board.',                              attachment:null, timestamp:nowTs, createdAt:new Date().toISOString() },
    { id:'msg_05', channel:'announcements', senderId:'usr_admin',     senderName:'ADMIN',                senderRole:'School Admin', text:'School will remain open on Saturday for extra classes for Class 9 and 10.',                                       attachment:null, timestamp:nowTs, createdAt:new Date().toISOString() },
    { id:'msg_06', channel:'teachers',      senderId:'usr_teacher2',  senderName:'Ms. Nadia Hussain',   senderRole:'Teacher',      text:'Chemistry lab equipment has been received. Lab sessions to start from next week.',                                 attachment:null, timestamp:nowTs, createdAt:new Date().toISOString() },
    { id:'msg_07', channel:'general',       senderId:'usr_teacher3',  senderName:'Mr. Asim Raza',       senderRole:'Teacher',      text:'Biology project submission deadline is end of this month. No extensions will be given.',                           attachment:null, timestamp:nowTs, createdAt:new Date().toISOString() },
    { id:'msg_08', channel:'announcements', senderId:'usr_principal', senderName:'Prof. Samina Kausar', senderRole:'Principal',    text:'Parent-Teacher Meeting is scheduled for 28th. All teachers must prepare progress reports.',                        attachment:null, timestamp:nowTs, createdAt:new Date().toISOString() },
  ];

  // ─── complaints ──────────────────────────────────────────────────────────────
  const complaints = [
    {
      id:'cmp_01', ticketNo:'CMP-2026-001',
      submittedBy:'usr_teacher1', submittedByName:'Mr. Tariq Aziz Raja', submittedByRole:'Teacher', submittedByStaffId:'stf_02',
      recipientRole:'Principal', recipientUserId:'usr_principal', recipientName:'Prof. Samina Kausar',
      category:'Resource Request', priority:'Normal',
      subject:'Physics Lab Equipment Request',
      description:'The physics lab lacks basic equipment for Class 10 practical experiments. Requesting procurement of voltmeters and ammeters.',
      status:'In Progress',
      replies:[
        { id:'rpl_01', userId:'usr_principal', userName:'Prof. Samina Kausar', userRole:'Principal', text:'Request noted. Will discuss in next staff meeting and arrange budget.', timestamp:nowTs },
      ],
      createdAt:nowTs, updatedAt:nowTs,
    },
    {
      id:'cmp_02', ticketNo:'CMP-2026-002',
      submittedBy:'usr_teacher2', submittedByName:'Ms. Nadia Hussain', submittedByRole:'Teacher', submittedByStaffId:'stf_03',
      recipientRole:'Office Staff', recipientUserId:'usr_office', recipientName:'Faisal Mehmood',
      category:'Administrative', priority:'Normal',
      subject:'Salary Slip Not Received',
      description:'I have not received my salary slip for the previous month. Please issue it at the earliest.',
      status:'Resolved',
      replies:[
        { id:'rpl_02', userId:'usr_office', userName:'Faisal Mehmood', userRole:'Office Staff', text:'Apologies for the delay. Salary slip has been generated and will be delivered today.', timestamp:nowTs },
      ],
      createdAt:nowTs, updatedAt:nowTs,
    },
    {
      id:'cmp_03', ticketNo:'CMP-2026-003',
      submittedBy:'usr_teacher3', submittedByName:'Mr. Asim Raza', submittedByRole:'Teacher', submittedByStaffId:'stf_04',
      recipientRole:'Principal', recipientUserId:'usr_principal', recipientName:'Prof. Samina Kausar',
      category:'Student Issue', priority:'Urgent',
      subject:'Student Attendance Policy Clarification',
      description:'Several Class 10 students have been absent frequently without valid reasons. Need clarity on the action to be taken for such cases.',
      status:'Open', replies:[],
      createdAt:nowTs, updatedAt:nowTs,
    },
    {
      id:'cmp_04', ticketNo:'CMP-2026-004',
      submittedBy:'usr_office', submittedByName:'Faisal Mehmood', submittedByRole:'Office Staff', submittedByStaffId:'stf_06',
      recipientRole:'Principal', recipientUserId:'usr_principal', recipientName:'Prof. Samina Kausar',
      category:'Maintenance', priority:'Normal',
      subject:'Generator Fuel Request',
      description:'The school generator fuel level is low. Requesting approval for purchase of diesel worth Rs. 8,000.',
      status:'Resolved',
      replies:[
        { id:'rpl_04', userId:'usr_principal', userName:'Prof. Samina Kausar', userRole:'Principal', text:'Approved. Please proceed with the purchase and submit the bill to the accounts office.', timestamp:nowTs },
      ],
      createdAt:nowTs, updatedAt:nowTs,
    },
  ];

  // ─── leaveRequests ───────────────────────────────────────────────────────────
  const leaveRequests = [
    { id:'lv_01', staffId:'stf_03', leaveType:'Sick Leave',   fromDate:`${month}-14`, toDate:`${month}-14`, reason:'Fever and flu — visited doctor.',   status:'Approved', reviewedBy:'usr_principal', createdAt:nowTs },
    { id:'lv_02', staffId:'stf_07', leaveType:'Casual Leave', fromDate:`${month}-20`, toDate:`${month}-21`, reason:'Family function in home city.',     status:'Pending',  reviewedBy:null,            createdAt:nowTs },
    { id:'lv_03', staffId:'stf_02', leaveType:'Casual Leave', fromDate:`${month}-28`, toDate:`${month}-28`, reason:'Personal work.',                    status:'Pending',  reviewedBy:null,            createdAt:nowTs },
  ];

  // ─── payrolls ────────────────────────────────────────────────────────────────
  const payrolls = [
    { id:'pr_01', staffId:'stf_01', month:prevMonth, basicSalary:140000, allowances:20000, bonus:0, deductions:0, netSalary:160000, status:'Paid', paymentMethod:'Bank Transfer', paidDate:`${prevMonth}-28`, paidAt:nowTs, remarks:'', autoGenerated:false },
    { id:'pr_02', staffId:'stf_02', month:prevMonth, basicSalary:75000,  allowances:10000, bonus:0, deductions:0, netSalary:85000,  status:'Paid', paymentMethod:'Bank Transfer', paidDate:`${prevMonth}-28`, paidAt:nowTs, remarks:'', autoGenerated:false },
    { id:'pr_03', staffId:'stf_03', month:prevMonth, basicSalary:65000,  allowances:8000,  bonus:0, deductions:0, netSalary:73000,  status:'Paid', paymentMethod:'Bank Transfer', paidDate:`${prevMonth}-28`, paidAt:nowTs, remarks:'', autoGenerated:false },
    { id:'pr_04', staffId:'stf_04', month:prevMonth, basicSalary:60000,  allowances:7000,  bonus:0, deductions:0, netSalary:67000,  status:'Paid', paymentMethod:'Bank Transfer', paidDate:`${prevMonth}-28`, paidAt:nowTs, remarks:'', autoGenerated:false },
    { id:'pr_05', staffId:'stf_05', month:prevMonth, basicSalary:58000,  allowances:6000,  bonus:0, deductions:0, netSalary:64000,  status:'Paid', paymentMethod:'Bank Transfer', paidDate:`${prevMonth}-28`, paidAt:nowTs, remarks:'', autoGenerated:false },
    { id:'pr_06', staffId:'stf_06', month:prevMonth, basicSalary:48000,  allowances:5000,  bonus:0, deductions:0, netSalary:53000,  status:'Paid', paymentMethod:'Bank Transfer', paidDate:`${prevMonth}-28`, paidAt:nowTs, remarks:'', autoGenerated:false },
    { id:'pr_07', staffId:'stf_07', month:prevMonth, basicSalary:25000,  allowances:2000,  bonus:0, deductions:0, netSalary:27000,  status:'Paid', paymentMethod:'Cash',          paidDate:`${prevMonth}-28`, paidAt:nowTs, remarks:'', autoGenerated:false },
    { id:'pr_08', staffId:'stf_08', month:prevMonth, basicSalary:55000,  allowances:5000,  bonus:0, deductions:0, netSalary:60000,  status:'Paid', paymentMethod:'Bank Transfer', paidDate:`${prevMonth}-28`, paidAt:nowTs, remarks:'', autoGenerated:false },
  ];

  // ─── documentLogs ────────────────────────────────────────────────────────────
  const documentLogs = [
    {
      id:'dlog_01', docType:'Fee Receipt', docTitle:'Fee Receipt – April 2026',
      certNo:'RCP-2026-7001', studentId:'std_01', studentName:'Muhammad Daniyal Khan',
      admissionNo:'IPG-2026-001', classId:'cls_10', className:'Class 10', section:'A',
      certFields:null, invoiceId:'inv_prev_01',
      issuedBy:'usr_office', issuedByRole:'Office Staff', issuedAt:nowTs,
    },
    {
      id:'dlog_02', docType:'Character Certificate', docTitle:'Character Certificate – Mahnoor Fatima',
      certNo:'CC-2026-001', studentId:'std_02', studentName:'Mahnoor Fatima',
      admissionNo:'IPG-2026-002', classId:'cls_10', className:'Class 10', section:'A',
      certFields:{ purpose:'University Admission' }, invoiceId:'',
      issuedBy:'usr_principal', issuedByRole:'Principal', issuedAt:nowTs,
    },
    {
      id:'dlog_03', docType:'Bonafide Certificate', docTitle:'Bonafide Certificate – Hamza Afridi',
      certNo:'BF-2026-001', studentId:'std_03', studentName:'Hamza Afridi',
      admissionNo:'IPG-2026-003', classId:'cls_9', className:'Class 9', section:'A',
      certFields:{ purpose:'Bank Account Opening' }, invoiceId:'',
      issuedBy:'usr_office', issuedByRole:'Office Staff', issuedAt:nowTs,
    },
  ];

  // ─── empty collections ───────────────────────────────────────────────────────
  const deletedStudents    = [];
  const deletedUsers       = [];
  const deletedDocuments   = [];
  const resultCards        = [];
  const savedResultCards   = [];
  const deletedResultCards = [];
  const archivedSessions   = [];
  const auditLogs          = [];

  // ─── return ──────────────────────────────────────────────────────────────────
  return {
    meta,
    settings,
    users,
    academicSessions,
    classes,
    subjects,
    staff,
    students,
    attendance,
    studentAttendance,
    feeStructures,
    feeInvoices,
    feePayments,
    finance,
    examinations,
    examMarks,
    timetable,
    events,
    messages,
    complaints,
    leaveRequests,
    payrolls,
    deletedStudents,
    deletedUsers,
    documentLogs,
    deletedDocuments,
    resultCards,
    savedResultCards,
    deletedResultCards,
    archivedSessions,
    auditLogs,
  };
}

export { buildInitialSeed };
