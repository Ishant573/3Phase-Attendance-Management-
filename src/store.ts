export interface User {
  id: number;
  username: string;
  email: string;
  password: string;
  first_name: string;
  is_superuser: boolean;
  is_staff: boolean;
}

export interface ClassGroup {
  id: number;
  name: string;
  created_at: Date;
}

export interface Section {
  id: number;
  name: string;
  class_group_id: number;
  created_at: Date;
}

export interface Subject {
  id: number;
  name: string;
  code: string;
  class_group_id: number;
  created_at: Date;
}

export interface Student {
  id: number;
  user_id: number | null;
  roll_number: string;
  name: string;
  father_name: string;
  email: string;
  phone: string;
  class_group_id: number | null;
  section_id: number | null;
  address: string;
  admission_date: string;
  profile_photo: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface Teacher {
  id: number;
  user_id: number | null;
  teacher_id: string;
  name: string;
  email: string;
  phone: string;
  subject_id: number | null;
  assigned_class_id: number | null;
  assigned_section_ids: number[];
  profile_photo: string | null;
  created_at: Date;
  updated_at: Date;
}

export type AttendanceStatus = 'present' | 'absent' | 'leave';

export interface Attendance {
  id: number;
  student_id: number;
  subject_id: number;
  class_group_id: number;
  section_id: number;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  marked_by_id: number | null;
  remarks: string;
  created_at: Date;
  updated_at: Date;
}

export interface Assignment {
  id: number;
  teacher_id: number;
  title: string;
  description: string;
  subject_id: number;
  assigned_class_ids: number[];
  assigned_section_ids: number[];
  due_date: string; // YYYY-MM-DD
  max_marks: number;
  file: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface Submission {
  id: number;
  assignment_id: number;
  student_id: number;
  uploaded_file: string;
  submission_date: Date;
  marks: number | null;
  remarks: string;
  feedback: string;
  is_evaluated: boolean;
  updated_at: Date;
}

export type PaymentStatus = 'paid' | 'partial' | 'pending' | 'overdue';

export interface Fee {
  id: number;
  student_id: number;
  total_fee: number;
  paid_fee: number;
  due_fee: number;
  payment_status: PaymentStatus;
  payment_date: string | null;
  due_date: string | null;
  remarks: string;
  created_at: Date;
  updated_at: Date;
}

export interface FeePayment {
  id: number;
  fee_id: number;
  amount: number;
  payment_date: Date;
  payment_method: string;
  receipt_number: string;
  remarks: string;
}

export interface AuditLog {
  id: number;
  user_id: number | null;
  action: string;
  model_name: string;
  object_id: number | null;
  details: string;
  ip_address: string;
  created_at: Date;
}

// ==================== In-Memory Data Store ====================

class InMemoryStore {
  private seq = {
    user: 10,
    classGroup: 10,
    section: 10,
    subject: 10,
    student: 10,
    teacher: 10,
    attendance: 100,
    assignment: 10,
    submission: 10,
    fee: 10,
    feePayment: 10,
    auditLog: 10,
  };

  users: User[] = [];
  classes: ClassGroup[] = [];
  sections: Section[] = [];
  subjects: Subject[] = [];
  students: Student[] = [];
  teachers: Teacher[] = [];
  attendances: Attendance[] = [];
  assignments: Assignment[] = [];
  submissions: Submission[] = [];
  fees: Fee[] = [];
  feePayments: FeePayment[] = [];
  auditLogs: AuditLog[] = [];

  constructor() {
    this.seed();
  }

  nextId(key: keyof typeof this.seq): number {
    this.seq[key] += 1;
    return this.seq[key];
  }

  private formatDateISO(d: Date): string {
    return d.toISOString().split('T')[0];
  }

  private daysAgoDate(days: number): Date {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d;
  }

  private seed() {
    const now = new Date();

    // Classes
    this.classes = [
      { id: 1, name: 'Class 10', created_at: this.daysAgoDate(60) },
      { id: 2, name: 'Class 11', created_at: this.daysAgoDate(60) },
      { id: 3, name: 'Class 12', created_at: this.daysAgoDate(60) },
    ];

    // Sections
    this.sections = [
      { id: 1, name: 'A', class_group_id: 1, created_at: this.daysAgoDate(60) },
      { id: 2, name: 'B', class_group_id: 1, created_at: this.daysAgoDate(60) },
      { id: 3, name: 'A', class_group_id: 2, created_at: this.daysAgoDate(60) },
      { id: 4, name: 'A', class_group_id: 3, created_at: this.daysAgoDate(60) },
    ];

    // Subjects
    this.subjects = [
      { id: 1, name: 'Mathematics', code: 'MATH101', class_group_id: 1, created_at: this.daysAgoDate(60) },
      { id: 2, name: 'Physics', code: 'PHY101', class_group_id: 1, created_at: this.daysAgoDate(60) },
      { id: 3, name: 'Computer Science', code: 'CS101', class_group_id: 1, created_at: this.daysAgoDate(60) },
      { id: 4, name: 'Chemistry', code: 'CHEM111', class_group_id: 2, created_at: this.daysAgoDate(60) },
      { id: 5, name: 'English', code: 'ENG121', class_group_id: 3, created_at: this.daysAgoDate(60) },
    ];

    // Users
    this.users = [
      {
        id: 1,
        username: 'admin',
        email: 'admin@attendancesystem.com',
        password: 'admin123',
        first_name: 'Admin',
        is_superuser: true,
        is_staff: true,
      },
      {
        id: 2,
        username: 'TCH0001',
        email: 'rajesh.sharma@school.edu',
        password: 'tch@0001',
        first_name: 'Rajesh',
        is_superuser: false,
        is_staff: true,
      },
      {
        id: 3,
        username: 'TCH0002',
        email: 'priya.nair@school.edu',
        password: 'tch@0002',
        first_name: 'Priya',
        is_superuser: false,
        is_staff: true,
      },
      {
        id: 4,
        username: 'STU100001',
        email: 'aarav.patel@student.edu',
        password: 'stu@0001',
        first_name: 'Aarav',
        is_superuser: false,
        is_staff: false,
      },
      {
        id: 5,
        username: 'STU100002',
        email: 'ananya.verma@student.edu',
        password: 'stu@0002',
        first_name: 'Ananya',
        is_superuser: false,
        is_staff: false,
      },
      {
        id: 6,
        username: 'STU100003',
        email: 'rohan.gupta@student.edu',
        password: 'stu@0003',
        first_name: 'Rohan',
        is_superuser: false,
        is_staff: false,
      },
      {
        id: 7,
        username: 'STU100004',
        email: 'sneha.iyer@student.edu',
        password: 'stu@0004',
        first_name: 'Sneha',
        is_superuser: false,
        is_staff: false,
      },
    ];

    // Teachers
    this.teachers = [
      {
        id: 1,
        user_id: 2,
        teacher_id: '0001',
        name: 'Dr. Rajesh Sharma',
        email: 'rajesh.sharma@school.edu',
        phone: '+91 9876543210',
        subject_id: 1,
        assigned_class_id: 1,
        assigned_section_ids: [1, 2],
        profile_photo: null,
        created_at: this.daysAgoDate(45),
        updated_at: now,
      },
      {
        id: 2,
        user_id: 3,
        teacher_id: '0002',
        name: 'Prof. Priya Nair',
        email: 'priya.nair@school.edu',
        phone: '+91 9876543211',
        subject_id: 2,
        assigned_class_id: 1,
        assigned_section_ids: [1],
        profile_photo: null,
        created_at: this.daysAgoDate(40),
        updated_at: now,
      },
    ];

    // Students
    this.students = [
      {
        id: 1,
        user_id: 4,
        roll_number: '202601100001',
        name: 'Aarav Patel',
        father_name: 'Suresh Patel',
        email: 'aarav.patel@student.edu',
        phone: '+91 9811112201',
        class_group_id: 1,
        section_id: 1,
        address: '42 MG Road, Sector 14, Gurugram',
        admission_date: '2026-04-01',
        profile_photo: null,
        created_at: this.daysAgoDate(50),
        updated_at: now,
      },
      {
        id: 2,
        user_id: 5,
        roll_number: '202601100002',
        name: 'Ananya Verma',
        father_name: 'Vikram Verma',
        email: 'ananya.verma@student.edu',
        phone: '+91 9811112202',
        class_group_id: 1,
        section_id: 1,
        address: '15 Park Avenue, New Delhi',
        admission_date: '2026-04-01',
        profile_photo: null,
        created_at: this.daysAgoDate(49),
        updated_at: now,
      },
      {
        id: 3,
        user_id: 6,
        roll_number: '202601100003',
        name: 'Rohan Gupta',
        father_name: 'Manoj Gupta',
        email: 'rohan.gupta@student.edu',
        phone: '+91 9811112203',
        class_group_id: 1,
        section_id: 2,
        address: '88 Civil Lines, Jaipur',
        admission_date: '2026-04-02',
        profile_photo: null,
        created_at: this.daysAgoDate(48),
        updated_at: now,
      },
      {
        id: 4,
        user_id: 7,
        roll_number: '202602100004',
        name: 'Sneha Iyer',
        father_name: 'Ramesh Iyer',
        email: 'sneha.iyer@student.edu',
        phone: '+91 9811112204',
        class_group_id: 2,
        section_id: 3,
        address: '12 Indiranagar, Bengaluru',
        admission_date: '2026-04-05',
        profile_photo: null,
        created_at: this.daysAgoDate(46),
        updated_at: now,
      },
    ];

    // Seed attendance for the last 7 days (including today) for Class 10 students
    let attId = 1;
    const statusesPattern: AttendanceStatus[] = ['present', 'present', 'present', 'absent', 'present', 'leave', 'present'];
    for (let dayOffset = 6; dayOffset >= 0; dayOffset--) {
      const dateStr = this.formatDateISO(this.daysAgoDate(dayOffset));
      const class10Students = this.students.filter((s) => s.class_group_id === 1);
      for (const student of class10Students) {
        for (const subjectId of [1, 2, 3]) {
          const status = statusesPattern[(dayOffset + student.id + subjectId) % statusesPattern.length];
          this.attendances.push({
            id: attId++,
            student_id: student.id,
            subject_id: subjectId,
            class_group_id: 1,
            section_id: student.section_id || 1,
            date: dateStr,
            status,
            marked_by_id: subjectId === 2 ? 2 : 1,
            remarks: '',
            created_at: this.daysAgoDate(dayOffset),
            updated_at: this.daysAgoDate(dayOffset),
          });
        }
      }
    }

    // Assignments
    const futureDate1 = new Date();
    futureDate1.setDate(futureDate1.getDate() + 5);
    const futureDate2 = new Date();
    futureDate2.setDate(futureDate2.getDate() + 10);
    const pastDate = this.daysAgoDate(3);

    this.assignments = [
      {
        id: 1,
        teacher_id: 1,
        title: 'Quadratic Equations Problem Set',
        description: 'Solve exercises 4.1 through 4.4 from the textbook and show all intermediate steps clearly.',
        subject_id: 1,
        assigned_class_ids: [1],
        assigned_section_ids: [1, 2],
        due_date: this.formatDateISO(futureDate1),
        max_marks: 100,
        file: null,
        created_at: this.daysAgoDate(4),
        updated_at: this.daysAgoDate(4),
      },
      {
        id: 2,
        teacher_id: 1,
        title: 'Trigonometry Lab Worksheet',
        description: 'Complete the sine and cosine wave plotting worksheet and upload a scanned PDF or image.',
        subject_id: 1,
        assigned_class_ids: [1],
        assigned_section_ids: [1],
        due_date: this.formatDateISO(pastDate),
        max_marks: 50,
        file: null,
        created_at: this.daysAgoDate(10),
        updated_at: this.daysAgoDate(10),
      },
      {
        id: 3,
        teacher_id: 2,
        title: 'Laws of Motion Case Study',
        description: 'Prepare a 2-page report illustrating Newton’s three laws with real-world engineering examples.',
        subject_id: 2,
        assigned_class_ids: [1],
        assigned_section_ids: [1],
        due_date: this.formatDateISO(futureDate2),
        max_marks: 100,
        file: null,
        created_at: this.daysAgoDate(2),
        updated_at: this.daysAgoDate(2),
      },
    ];

    // Submissions
    this.submissions = [
      {
        id: 1,
        assignment_id: 2,
        student_id: 1,
        uploaded_file: '',
        submission_date: this.daysAgoDate(4),
        marks: 46,
        remarks: 'Excellent work',
        feedback: 'Very clean derivations and accurate graph plots.',
        is_evaluated: true,
        updated_at: this.daysAgoDate(2),
      },
      {
        id: 2,
        assignment_id: 1,
        student_id: 2,
        uploaded_file: '',
        submission_date: this.daysAgoDate(1),
        marks: null,
        remarks: '',
        feedback: '',
        is_evaluated: false,
        updated_at: this.daysAgoDate(1),
      },
    ];

    // Fees
    this.fees = [
      {
        id: 1,
        student_id: 1,
        total_fee: 1200,
        paid_fee: 1200,
        due_fee: 0,
        payment_status: 'paid',
        payment_date: this.formatDateISO(this.daysAgoDate(15)),
        due_date: '2026-12-31',
        remarks: 'Annual Tuition Fee',
        created_at: this.daysAgoDate(25),
        updated_at: this.daysAgoDate(15),
      },
      {
        id: 2,
        student_id: 2,
        total_fee: 1200,
        paid_fee: 600,
        due_fee: 600,
        payment_status: 'partial',
        payment_date: this.formatDateISO(this.daysAgoDate(10)),
        due_date: '2026-12-31',
        remarks: 'Annual Tuition Fee - Installment 1 Paid',
        created_at: this.daysAgoDate(24),
        updated_at: this.daysAgoDate(10),
      },
      {
        id: 3,
        student_id: 3,
        total_fee: 1200,
        paid_fee: 0,
        due_fee: 1200,
        payment_status: 'pending',
        payment_date: null,
        due_date: '2026-12-20',
        remarks: 'Annual Tuition Fee',
        created_at: this.daysAgoDate(20),
        updated_at: this.daysAgoDate(20),
      },
      {
        id: 4,
        student_id: 4,
        total_fee: 1500,
        paid_fee: 1000,
        due_fee: 500,
        payment_status: 'partial',
        payment_date: this.formatDateISO(this.daysAgoDate(8)),
        due_date: '2026-12-31',
        remarks: 'Class 11 Tuition Fee',
        created_at: this.daysAgoDate(18),
        updated_at: this.daysAgoDate(8),
      },
    ];

    // Fee Payments
    this.feePayments = [
      {
        id: 1,
        fee_id: 1,
        amount: 1200,
        payment_date: this.daysAgoDate(15),
        payment_method: 'online',
        receipt_number: 'RCP-202612-0001',
        remarks: 'Full payment',
      },
      {
        id: 2,
        fee_id: 2,
        amount: 600,
        payment_date: this.daysAgoDate(10),
        payment_method: 'card',
        receipt_number: 'RCP-202612-0002',
        remarks: 'First installment',
      },
      {
        id: 3,
        fee_id: 4,
        amount: 1000,
        payment_date: this.daysAgoDate(8),
        payment_method: 'cash',
        receipt_number: 'RCP-202612-0003',
        remarks: 'Partial payment',
      },
    ];

    // Audit Logs
    this.auditLogs = [
      {
        id: 1,
        user_id: 1,
        action: 'Create',
        model_name: 'Student',
        object_id: 1,
        details: 'Created student Aarav Patel',
        ip_address: '127.0.0.1',
        created_at: this.daysAgoDate(5),
      },
      {
        id: 2,
        user_id: 2,
        action: 'Mark Attendance',
        model_name: 'Attendance',
        object_id: null,
        details: 'Marked attendance for Class 10 Section A',
        ip_address: '127.0.0.1',
        created_at: this.daysAgoDate(2),
      },
      {
        id: 3,
        user_id: 1,
        action: 'Payment',
        model_name: 'Fee',
        object_id: 4,
        details: 'Payment of $1000 received from Sneha Iyer',
        ip_address: '127.0.0.1',
        created_at: this.daysAgoDate(1),
      },
    ];
  }

  // ==================== Helpers ====================

  generateRollNumber(): string {
    let roll = '';
    do {
      roll = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)).join('');
    } while (this.students.some((s) => s.roll_number === roll));
    return roll;
  }

  generateTeacherId(): string {
    const last = this.teachers.reduce((max, t) => {
      const n = parseInt(t.teacher_id, 10);
      return !isNaN(n) && n > max ? n : max;
    }, 0);
    return String(last + 1).padStart(4, '0');
  }

  generateReceiptNumber(): string {
    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const lastNum = this.feePayments.reduce((max, p) => {
      const parts = p.receipt_number.split('-');
      const n = parseInt(parts[parts.length - 1], 10);
      return !isNaN(n) && n > max ? n : max;
    }, 0);
    return `RCP-${ym}-${String(lastNum + 1).padStart(4, '0')}`;
  }

  logAudit(userId: number | null, action: string, modelName: string, objectId: number | null = null, details = '', ip = '127.0.0.1') {
    this.auditLogs.unshift({
      id: this.nextId('auditLog'),
      user_id: userId,
      action,
      model_name: modelName,
      object_id: objectId,
      details,
      ip_address: ip,
      created_at: new Date(),
    });
  }

  getClassById(id: number | null): ClassGroup | undefined {
    return id ? this.classes.find((c) => c.id === id) : undefined;
  }

  getSectionById(id: number | null): Section | undefined {
    return id ? this.sections.find((s) => s.id === id) : undefined;
  }

  getSubjectById(id: number | null): Subject | undefined {
    return id ? this.subjects.find((s) => s.id === id) : undefined;
  }

  getStudentById(id: number | null): Student | undefined {
    return id ? this.students.find((s) => s.id === id) : undefined;
  }

  getTeacherById(id: number | null): Teacher | undefined {
    return id ? this.teachers.find((t) => t.id === id) : undefined;
  }

  getUserById(id: number | null): User | undefined {
    return id ? this.users.find((u) => u.id === id) : undefined;
  }

  getAttendanceStats(studentId: number, subjectId?: number) {
    let records = this.attendances.filter((a) => a.student_id === studentId);
    if (subjectId) {
      records = records.filter((a) => a.subject_id === subjectId);
    }
    const total = records.length;
    const present = records.filter((a) => a.status === 'present').length;
    const absent = records.filter((a) => a.status === 'absent').length;
    const leave = records.filter((a) => a.status === 'leave').length;
    const percentage = total > 0 ? Math.round((present / total) * 1000) / 10 : 0;
    return { total, present, absent, leave, percentage };
  }

  getSubjectWiseAttendance(student: Student) {
    const classSubjects = this.subjects.filter((s) => s.class_group_id === student.class_group_id);
    return classSubjects.map((subject) => ({
      subject,
      stats: this.getAttendanceStats(student.id, subject.id),
    }));
  }

  getMonthlyAttendance(student: Student, year?: number, month?: number) {
    const now = new Date();
    const y = year || now.getFullYear();
    const m = month || now.getMonth() + 1;
    const prefix = `${y}-${String(m).padStart(2, '0')}`;

    const records = this.attendances
      .filter((a) => a.student_id === student.id && a.date.startsWith(prefix))
      .sort((a, b) => a.date.localeCompare(b.date));

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const fullMonths = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];

    const dates: string[] = [];
    const statuses: AttendanceStatus[] = [];

    for (const r of records) {
      const parts = r.date.split('-');
      const day = parts[2];
      const monIdx = parseInt(parts[1], 10) - 1;
      dates.push(`${day} ${months[monIdx] || ''}`);
      statuses.push(r.status);
    }

    return {
      dates,
      statuses,
      month: `${fullMonths[m - 1]} ${y}`,
    };
  }

  recalculateFee(fee: Fee) {
    fee.due_fee = Math.max(0, fee.total_fee - fee.paid_fee);
    if (fee.paid_fee >= fee.total_fee) {
      fee.payment_status = 'paid';
    } else if (fee.paid_fee > 0) {
      fee.payment_status = 'partial';
    } else {
      fee.payment_status = 'pending';
    }
    fee.updated_at = new Date();
  }
}

export const store = new InMemoryStore();
