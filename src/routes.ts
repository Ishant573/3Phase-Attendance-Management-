import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { FlashMessage } from './session.js';
import { store, User, Teacher, Student, AttendanceStatus } from './store.js';
import {
  generateAttendancePdf,
  generateFeeReportPdf,
  generateFeeReceiptPdf,
  exportAttendanceExcel,
  exportFeeExcel,
} from './reports.js';

export const MEDIA_DIR = path.join('/tmp', 'media');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, MEDIA_DIR);
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

// SessionData is defined in ./session.ts

interface AuthedRequest extends Request {
  currentUser?: User;
  currentTeacher?: Teacher;
  currentStudent?: Student;
}

function addFlash(req: Request, tags: FlashMessage['tags'], text: string) {
  if (!req.session.messages) {
    req.session.messages = [];
  }
  req.session.messages.push({ tags, text });
}

function paramInt(val: string | string[] | undefined): number {
  return parseInt(Array.isArray(val) ? val[0] : (val || ''), 10);
}

export function timesince(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const seconds = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (seconds < 60) return `${seconds} seconds`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'}`;
}

export function formatDateReadable(dateInput: Date | string): string {
  if (!dateInput) return '-';
  const d = typeof dateInput === 'string' ? new Date(dateInput + (dateInput.length === 10 ? 'T00:00:00' : '')) : dateInput;
  if (isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateLong(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function paginate<T>(items: T[], pageParam: unknown, perPage: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  let page = parseInt(String(pageParam || '1'), 10);
  if (isNaN(page) || page < 1) page = 1;
  if (page > totalPages) page = totalPages;
  const start = (page - 1) * perPage;
  return {
    items: items.slice(start, start + perPage),
    number: page,
    totalPages,
    hasOtherPages: totalPages > 1,
    hasPrevious: page > 1,
    hasNext: page < totalPages,
    previousPageNumber: page - 1,
    nextPageNumber: page + 1,
    pageRange: Array.from({ length: totalPages }, (_, i) => i + 1),
  };
}

function getRoleContext(user: User | undefined) {
  const ctx: {
    user: User | null;
    is_admin: boolean;
    is_teacher: boolean;
    is_student: boolean;
    teacher: Teacher | null;
    student: Student | null;
  } = {
    user: user || null,
    is_admin: false,
    is_teacher: false,
    is_student: false,
    teacher: null,
    student: null,
  };
  if (!user) return ctx;
  if (user.is_superuser) {
    ctx.is_admin = true;
  } else {
    const t = store.teachers.find((item) => item.user_id === user.id || item.email === user.email) || null;
    if (t) {
      ctx.is_teacher = true;
      ctx.teacher = t;
    }
    const s = store.students.find((item) => item.user_id === user.id || item.email === user.email) || null;
    if (s) {
      ctx.is_student = true;
      ctx.student = s;
    }
  }
  return ctx;
}

export function attachLocals(req: AuthedRequest, res: Response, next: NextFunction) {
  let user = req.session.userId ? store.getUserById(req.session.userId) : undefined;
  if (!user && req.session.username) {
    user = store.users.find((u) => u.username === req.session.username);
  }
  req.currentUser = user;

  const roleCtx = getRoleContext(user);
  res.locals.user = roleCtx.user;
  res.locals.is_admin = roleCtx.is_admin;
  res.locals.is_teacher = roleCtx.is_teacher;
  res.locals.is_student = roleCtx.is_student;
  res.locals.teacher = roleCtx.teacher;
  res.locals.student = roleCtx.student;

  res.locals.currentPath = req.path;
  const isRedirectRoute = req.path === '/' || req.path === '/dashboard/' || req.path === '/dashboard';
  const flashMessages = req.session.messages || [];
  res.locals.messages = flashMessages;
  if (flashMessages.length > 0 && !req.path.startsWith('/ajax/') && !isRedirectRoute) {
    req.session.messages = [];
  }

  res.locals.timesince = timesince;
  res.locals.formatDateReadable = formatDateReadable;
  res.locals.formatDateLong = formatDateLong;
  res.locals.todayStr = new Date().toISOString().split('T')[0];
  res.locals.todayFormatted = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  res.locals.store = store;

  next();
}

function safeNextUrl(nextVal: unknown, prefix: string, fallback: string): string {
  const s = String(nextVal || '').trim();
  if (s.startsWith(prefix) && !s.startsWith('//')) {
    return s;
  }
  return fallback;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    res.redirect(`/login/?next=${encodeURIComponent(req.originalUrl)}`);
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.currentUser || !req.currentUser.is_superuser) {
    if (req.currentUser) {
      addFlash(req, 'info', 'Please sign in with an Admin account to access the Admin Portal.');
    }
    res.redirect(`/login/?portal=admin&next=${encodeURIComponent(req.originalUrl)}`);
    return;
  }
  next();
}

function requireTeacher(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    res.redirect(`/login/?portal=teacher&next=${encodeURIComponent(req.originalUrl)}`);
    return;
  }
  const teacher = store.teachers.find(
    (t) => t.user_id === req.currentUser!.id || t.email === req.currentUser!.email
  );
  if (!teacher) {
    addFlash(req, 'info', 'Please sign in with your Teacher credentials to open the Teacher Portal.');
    res.redirect(`/login/?portal=teacher&next=${encodeURIComponent(req.originalUrl)}`);
    return;
  }
  req.currentTeacher = teacher;
  res.locals.teacher = teacher;
  next();
}

function requireStudent(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    res.redirect(`/login/?portal=student&next=${encodeURIComponent(req.originalUrl)}`);
    return;
  }
  const student = store.students.find(
    (s) => s.user_id === req.currentUser!.id || s.email === req.currentUser!.email
  );
  if (!student) {
    addFlash(req, 'info', 'Please sign in with your Student credentials to open the Student Portal.');
    res.redirect(`/login/?portal=student&next=${encodeURIComponent(req.originalUrl)}`);
    return;
  }
  req.currentStudent = student;
  res.locals.student = student;
  next();
}

export function createRouter() {
  const router = express.Router();

  // ==================== Authentication ====================

  router.get('/', (req: AuthedRequest, res: Response) => {
    if (req.currentUser) {
      res.redirect('/dashboard/');
      return;
    }
    res.render('index');
  });

  router.get('/login/', (req: AuthedRequest, res: Response) => {
    const portalRaw = String(req.query.portal || '').toLowerCase();
    const portal = ['admin', 'teacher', 'student'].includes(portalRaw) ? portalRaw : '';
    const nextUrl = String(req.query.next || '');

    if (req.currentUser) {
      const roleCtx = getRoleContext(req.currentUser);
      if (!portal) {
        res.redirect('/dashboard/');
        return;
      }
      if (portal === 'admin' && roleCtx.is_admin) {
        res.redirect(safeNextUrl(nextUrl, '/admin/', '/admin/dashboard/'));
        return;
      }
      if (portal === 'teacher' && roleCtx.is_teacher) {
        res.redirect(safeNextUrl(nextUrl, '/teacher/', '/teacher/dashboard/'));
        return;
      }
      if (portal === 'student' && roleCtx.is_student) {
        res.redirect(safeNextUrl(nextUrl, '/student/', '/student/dashboard/'));
        return;
      }
    }

    res.render('login', { portal, nextUrl });
  });

  router.post('/login/', (req: AuthedRequest, res: Response) => {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const portalRaw = String(req.body.portal || '').toLowerCase();
    const portal = ['admin', 'teacher', 'student'].includes(portalRaw) ? portalRaw : '';
    const nextUrl = String(req.body.next || '');

    const loginRedirect = portal
      ? `/login/?portal=${encodeURIComponent(portal)}${nextUrl ? '&next=' + encodeURIComponent(nextUrl) : ''}`
      : '/login/';

    if (!username || !password) {
      addFlash(req, 'danger', 'Please enter both username and password.');
      res.redirect(loginRedirect);
      return;
    }

    const user = store.users.find(
      (u) => (u.username === username || u.email === username) && u.password === password
    );

    if (!user) {
      addFlash(req, 'danger', 'Invalid username or password.');
      res.redirect(loginRedirect);
      return;
    }

    const roleCtx = getRoleContext(user);
    if (portal === 'admin' && !roleCtx.is_admin) {
      addFlash(req, 'danger', 'Invalid Admin credentials. Please sign in with an Admin account.');
      res.redirect(loginRedirect);
      return;
    }
    if (portal === 'teacher' && !roleCtx.is_teacher) {
      addFlash(req, 'danger', 'Invalid Teacher credentials. Please sign in with a Teacher account.');
      res.redirect(loginRedirect);
      return;
    }
    if (portal === 'student' && !roleCtx.is_student) {
      addFlash(req, 'danger', 'Invalid Student credentials. Please sign in with a Student account.');
      res.redirect(loginRedirect);
      return;
    }

    req.session.userId = user.id;
    req.session.username = user.username;
    store.logAudit(user.id, 'Login', 'User', user.id, `User ${user.username} logged in`, req.ip || '');
    addFlash(req, 'success', `Welcome back, ${user.username}!`);

    if (portal === 'admin') {
      res.redirect(safeNextUrl(nextUrl, '/admin/', '/admin/dashboard/'));
      return;
    }
    if (portal === 'teacher') {
      res.redirect(safeNextUrl(nextUrl, '/teacher/', '/teacher/dashboard/'));
      return;
    }
    if (portal === 'student') {
      res.redirect(safeNextUrl(nextUrl, '/student/', '/student/dashboard/'));
      return;
    }

    res.redirect('/dashboard/');
  });

  router.get('/logout/', (req: AuthedRequest, res: Response) => {
    if (req.currentUser) {
      store.logAudit(req.currentUser.id, 'Logout', 'User', req.currentUser.id, '', req.ip || '');
    }
    req.session.userId = undefined;
    req.session.username = undefined;
    addFlash(req, 'info', 'You have been logged out successfully.');
    res.redirect('/login/');
  });

  router.get('/forgot-password/', (_req: Request, res: Response) => {
    res.render('forgot_password');
  });

  router.post('/forgot-password/', (req: Request, res: Response) => {
    const email = String(req.body.email || '').trim();
    const user = store.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (user) {
      store.logAudit(user.id, 'Password Reset Request', 'User', user.id, '', req.ip || '');
      addFlash(req, 'success', `Password reset link sent to ${email}`);
    } else {
      addFlash(req, 'danger', 'No account found with this email address.');
    }
    res.redirect('/forgot-password/');
  });

  router.get('/change-password/', requireAuth, (_req: AuthedRequest, res: Response) => {
    res.render('change_password', { error: null });
  });

  router.post('/change-password/', requireAuth, (req: AuthedRequest, res: Response) => {
    const oldPassword = String(req.body.old_password || '');
    const newPassword = String(req.body.new_password || '');
    const confirmPassword = String(req.body.confirm_password || '');
    const user = req.currentUser!;

    if (user.password !== oldPassword) {
      addFlash(req, 'danger', 'Current password is incorrect.');
      res.redirect('/change-password/');
      return;
    }
    if (!newPassword || newPassword !== confirmPassword) {
      addFlash(req, 'danger', 'New passwords do not match.');
      res.redirect('/change-password/');
      return;
    }
    user.password = newPassword;
    store.logAudit(user.id, 'Password Changed', 'User', user.id, '', req.ip || '');
    addFlash(req, 'success', 'Password changed successfully!');
    res.redirect('/dashboard/');
  });

  router.get('/dashboard/', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    if (user.is_superuser) {
      res.redirect('/admin/dashboard/');
      return;
    }
    if (store.teachers.some((t) => t.user_id === user.id || t.email === user.email)) {
      res.redirect('/teacher/dashboard/');
      return;
    }
    if (store.students.some((s) => s.user_id === user.id)) {
      res.redirect('/student/dashboard/');
      return;
    }
    res.redirect('/admin/dashboard/');
  });

  // ==================== ADMIN VIEWS ====================

  router.get('/admin/dashboard/', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const totalStudents = store.students.length;
    const totalTeachers = store.teachers.length;
    const totalClasses = store.classes.length;
    const totalAttendance = store.attendances.length;
    const attended = store.attendances.filter((a) => a.status === 'present').length;
    const attendancePct = totalAttendance > 0 ? Math.round((attended / totalAttendance) * 1000) / 10 : 0;

    const totalFee = store.fees.reduce((sum, f) => sum + f.total_fee, 0);
    const paidFee = store.fees.reduce((sum, f) => sum + f.paid_fee, 0);
    const dueFee = store.fees.reduce((sum, f) => sum + f.due_fee, 0);

    const statusCounts = new Map<string, number>();
    for (const fee of store.fees) {
      statusCounts.set(fee.payment_status, (statusCounts.get(fee.payment_status) || 0) + 1);
    }
    const feeData = Array.from(statusCounts.entries()).map(([payment_status, count]) => ({
      payment_status,
      count,
    }));

    const recentActivities = store.auditLogs.slice(0, 10).map((log) => ({
      ...log,
      username: store.getUserById(log.user_id)?.username || 'System',
    }));

    res.render('admin/dashboard', {
      urlName: 'admin_dashboard',
      total_students: totalStudents,
      total_teachers: totalTeachers,
      total_classes: totalClasses,
      attendance_pct: attendancePct,
      total_fee: totalFee,
      paid_fee: paidFee,
      due_fee: dueFee,
      recent_activities: recentActivities,
      fee_data: JSON.stringify(feeData),
    });
  });

  // ----- Student Management -----

  router.get('/admin/students/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const searchQuery = String(req.query.search || '').trim();
    let list = store.students.map((s) => ({
      ...s,
      class_group_name: store.getClassById(s.class_group_id)?.name || '-',
      section_name: store.getSectionById(s.section_id)?.name || '-',
    }));

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.roll_number.toLowerCase().includes(q) ||
          s.class_group_name.toLowerCase().includes(q) ||
          s.section_name.toLowerCase().includes(q)
      );
    }

    const pageObj = paginate(list, req.query.page, 20);
    res.render('admin/students', {
      urlName: 'admin_students',
      students: pageObj,
      search_query: searchQuery,
    });
  });

  router.get('/admin/students/add/', requireAdmin, (_req: AuthedRequest, res: Response) => {
    res.render('admin/student_form', {
      urlName: 'admin_add_student',
      title: 'Add Student',
      studentObj: null,
      classes: store.classes,
      sections: store.sections,
      errors: [],
    });
  });

  router.post(
    '/admin/students/add/',
    requireAdmin,
    upload.single('profile_photo'),
    (req: AuthedRequest, res: Response) => {
      const name = String(req.body.name || '').trim();
      const father_name = String(req.body.father_name || '').trim();
      const email = String(req.body.email || '').trim();
      const phone = String(req.body.phone || '').trim();
      const class_group_id = parseInt(req.body.class_group, 10) || null;
      const section_id = parseInt(req.body.section, 10) || null;
      const address = String(req.body.address || '').trim();

      const errors: string[] = [];
      if (!name) errors.push('name: This field is required.');
      if (!father_name) errors.push("father_name: This field is required.");
      if (!email) errors.push('email: This field is required.');
      if (store.students.some((s) => s.email.toLowerCase() === email.toLowerCase())) {
        errors.push('email: Student with this email already exists.');
      }

      if (errors.length > 0) {
        addFlash(req, 'danger', 'Please correct the errors below.');
        res.render('admin/student_form', {
          urlName: 'admin_add_student',
          title: 'Add Student',
          studentObj: { name, father_name, email, phone, class_group_id, section_id, address },
          classes: store.classes,
          sections: store.sections,
          errors,
        });
        return;
      }

      const rollNumber = store.generateRollNumber();
      const username = `STU${rollNumber.slice(-6)}`;
      const password = `stu@${rollNumber.slice(-4)}`;

      const userId = store.nextId('user');
      store.users.push({
        id: userId,
        username,
        email,
        password,
        first_name: name.split(' ')[0] || name,
        is_superuser: false,
        is_staff: false,
      });

      const studentId = store.nextId('student');
      const now = new Date();
      store.students.push({
        id: studentId,
        user_id: userId,
        roll_number: rollNumber,
        name,
        father_name,
        email,
        phone,
        class_group_id,
        section_id,
        address,
        admission_date: now.toISOString().split('T')[0],
        profile_photo: req.file ? `/media/${req.file.filename}` : null,
        created_at: now,
        updated_at: now,
      });

      store.logAudit(req.currentUser!.id, 'Create', 'Student', studentId, `Created student ${name}`, req.ip || '');
      addFlash(req, 'success', `Student added! Username: ${username}, Password: ${password}`);
      res.redirect('/admin/students/');
    }
  );

  router.get('/admin/students/edit/:student_id/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.student_id);
    const studentObj = store.getStudentById(id);
    if (!studentObj) {
      addFlash(req, 'danger', 'Student not found.');
      res.redirect('/admin/students/');
      return;
    }
    res.render('admin/student_form', {
      urlName: 'admin_edit_student',
      title: 'Edit Student',
      studentObj,
      classes: store.classes,
      sections: store.sections,
      errors: [],
    });
  });

  router.post(
    '/admin/students/edit/:student_id/',
    requireAdmin,
    upload.single('profile_photo'),
    (req: AuthedRequest, res: Response) => {
      const id = paramInt(req.params.student_id);
      const studentObj = store.getStudentById(id);
      if (!studentObj) {
        addFlash(req, 'danger', 'Student not found.');
        res.redirect('/admin/students/');
        return;
      }

      studentObj.name = String(req.body.name || studentObj.name).trim();
      studentObj.father_name = String(req.body.father_name || studentObj.father_name).trim();
      studentObj.email = String(req.body.email || studentObj.email).trim();
      studentObj.phone = String(req.body.phone || studentObj.phone).trim();
      studentObj.class_group_id = parseInt(req.body.class_group, 10) || null;
      studentObj.section_id = parseInt(req.body.section, 10) || null;
      studentObj.address = String(req.body.address || '').trim();
      if (req.file) {
        studentObj.profile_photo = `/media/${req.file.filename}`;
      }
      studentObj.updated_at = new Date();

      store.logAudit(req.currentUser!.id, 'Update', 'Student', studentObj.id, `Updated student ${studentObj.name}`, req.ip || '');
      addFlash(req, 'success', 'Student updated successfully!');
      res.redirect('/admin/students/');
    }
  );

  router.post('/admin/students/delete/:student_id/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.student_id);
    const idx = store.students.findIndex((s) => s.id === id);
    if (idx !== -1) {
      const studentObj = store.students[idx];
      if (studentObj.user_id) {
        store.users = store.users.filter((u) => u.id !== studentObj.user_id);
      }
      store.attendances = store.attendances.filter((a) => a.student_id !== id);
      store.submissions = store.submissions.filter((sub) => sub.student_id !== id);
      const feeIds = store.fees.filter((f) => f.student_id === id).map((f) => f.id);
      store.feePayments = store.feePayments.filter((p) => !feeIds.includes(p.fee_id));
      store.fees = store.fees.filter((f) => f.student_id !== id);
      store.students.splice(idx, 1);

      store.logAudit(req.currentUser!.id, 'Delete', 'Student', id, `Deleted student ${studentObj.name}`, req.ip || '');
      addFlash(req, 'success', 'Student deleted successfully!');
    }
    res.redirect('/admin/students/');
  });

  // ----- Teacher Management -----

  router.get('/admin/teachers/', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const list = store.teachers.map((t) => ({
      ...t,
      subject_name: store.getSubjectById(t.subject_id)?.name || '-',
      assigned_class_name: store.getClassById(t.assigned_class_id)?.name || '-',
      assigned_sections_list: t.assigned_section_ids
        .map((sid) => {
          const sec = store.getSectionById(sid);
          const cls = sec ? store.getClassById(sec.class_group_id) : undefined;
          return sec ? `${cls?.name || ''} - Section ${sec.name}` : '';
        })
        .filter(Boolean),
    }));

    res.render('admin/teachers', {
      urlName: 'admin_teachers',
      teachers: list,
    });
  });

  router.get('/admin/teachers/add/', requireAdmin, (_req: AuthedRequest, res: Response) => {
    res.render('admin/teacher_form', {
      urlName: 'admin_add_teacher',
      title: 'Add Teacher',
      teacherObj: null,
      subjects: store.subjects,
      classes: store.classes,
      sections: store.sections,
    });
  });

  router.post(
    '/admin/teachers/add/',
    requireAdmin,
    upload.single('profile_photo'),
    (req: AuthedRequest, res: Response) => {
      const name = String(req.body.name || '').trim();
      const email = String(req.body.email || '').trim();
      const phone = String(req.body.phone || '').trim();
      const subject_id = parseInt(req.body.subject, 10) || null;
      const assigned_class_id = parseInt(req.body.assigned_class, 10) || null;
      const rawSections = req.body.assigned_sections;
      const assigned_section_ids = Array.isArray(rawSections)
        ? rawSections.map((v: string) => parseInt(v, 10)).filter((n: number) => !isNaN(n))
        : rawSections
        ? [parseInt(rawSections, 10)].filter((n: number) => !isNaN(n))
        : [];

      const teacherCode = store.generateTeacherId();
      const username = `TCH${teacherCode}`;
      const password = `tch@${teacherCode.slice(-4)}`;

      const userId = store.nextId('user');
      store.users.push({
        id: userId,
        username,
        email,
        password,
        first_name: name.split(' ')[0] || name,
        is_superuser: false,
        is_staff: true,
      });

      const id = store.nextId('teacher');
      const now = new Date();
      store.teachers.push({
        id,
        user_id: userId,
        teacher_id: teacherCode,
        name,
        email,
        phone,
        subject_id,
        assigned_class_id,
        assigned_section_ids,
        profile_photo: req.file ? `/media/${req.file.filename}` : null,
        created_at: now,
        updated_at: now,
      });

      store.logAudit(req.currentUser!.id, 'Create', 'Teacher', id, `Created teacher ${name}`, req.ip || '');
      addFlash(req, 'success', `Teacher added! Username: ${username}, Password: ${password}`);
      res.redirect('/admin/teachers/');
    }
  );

  router.get('/admin/teachers/edit/:teacher_id/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.teacher_id);
    const teacherObj = store.getTeacherById(id);
    if (!teacherObj) {
      addFlash(req, 'danger', 'Teacher not found.');
      res.redirect('/admin/teachers/');
      return;
    }
    res.render('admin/teacher_form', {
      urlName: 'admin_edit_teacher',
      title: 'Edit Teacher',
      teacherObj,
      subjects: store.subjects,
      classes: store.classes,
      sections: store.sections,
    });
  });

  router.post(
    '/admin/teachers/edit/:teacher_id/',
    requireAdmin,
    upload.single('profile_photo'),
    (req: AuthedRequest, res: Response) => {
      const id = paramInt(req.params.teacher_id);
      const teacherObj = store.getTeacherById(id);
      if (!teacherObj) {
        addFlash(req, 'danger', 'Teacher not found.');
        res.redirect('/admin/teachers/');
        return;
      }

      teacherObj.name = String(req.body.name || teacherObj.name).trim();
      teacherObj.email = String(req.body.email || teacherObj.email).trim();
      teacherObj.phone = String(req.body.phone || teacherObj.phone).trim();
      teacherObj.subject_id = parseInt(req.body.subject, 10) || null;
      teacherObj.assigned_class_id = parseInt(req.body.assigned_class, 10) || null;
      const rawSections = req.body.assigned_sections;
      teacherObj.assigned_section_ids = Array.isArray(rawSections)
        ? rawSections.map((v: string) => parseInt(v, 10)).filter((n: number) => !isNaN(n))
        : rawSections
        ? [parseInt(rawSections, 10)].filter((n: number) => !isNaN(n))
        : [];
      teacherObj.updated_at = new Date();

      store.logAudit(req.currentUser!.id, 'Update', 'Teacher', teacherObj.id, `Updated teacher ${teacherObj.name}`, req.ip || '');
      addFlash(req, 'success', 'Teacher updated successfully!');
      res.redirect('/admin/teachers/');
    }
  );

  router.post('/admin/teachers/delete/:teacher_id/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.teacher_id);
    const idx = store.teachers.findIndex((t) => t.id === id);
    if (idx !== -1) {
      const teacherObj = store.teachers[idx];
      if (teacherObj.user_id) {
        store.users = store.users.filter((u) => u.id !== teacherObj.user_id);
      }
      store.teachers.splice(idx, 1);
      store.logAudit(req.currentUser!.id, 'Delete', 'Teacher', id, `Deleted teacher ${teacherObj.name}`, req.ip || '');
      addFlash(req, 'success', 'Teacher deleted successfully!');
    }
    res.redirect('/admin/teachers/');
  });

  // ----- Class, Section & Subject Management -----

  router.get('/admin/classes/', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const classes = store.classes.map((c) => ({
      ...c,
      student_count: store.students.filter((s) => s.class_group_id === c.id).length,
      teacher_count: store.teachers.filter((t) => t.assigned_class_id === c.id).length,
      subject_count: store.subjects.filter((sub) => sub.class_group_id === c.id).length,
    }));

    const sections = store.sections.map((sec) => ({
      ...sec,
      class_group_name: store.getClassById(sec.class_group_id)?.name || '-',
    }));

    const subjects = store.subjects.map((sub) => ({
      ...sub,
      class_group_name: store.getClassById(sub.class_group_id)?.name || '-',
    }));

    res.render('admin/classes', {
      urlName: 'admin_classes',
      classes,
      sections,
      subjects,
    });
  });

  router.post('/admin/classes/add/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const name = String(req.body.name || '').trim();
    if (name && !store.classes.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      const id = store.nextId('classGroup');
      store.classes.push({ id, name, created_at: new Date() });
      store.logAudit(req.currentUser!.id, 'Create', 'Class', id, `Created class ${name}`, req.ip || '');
      addFlash(req, 'success', 'Class added successfully!');
    }
    res.redirect('/admin/classes/');
  });

  router.post('/admin/classes/delete/:class_id/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.class_id);
    store.classes = store.classes.filter((c) => c.id !== id);
    store.sections = store.sections.filter((s) => s.class_group_id !== id);
    store.subjects = store.subjects.filter((s) => s.class_group_id !== id);
    addFlash(req, 'success', 'Class deleted successfully!');
    res.redirect('/admin/classes/');
  });

  router.get('/admin/sections/', requireAdmin, (_req, res) => res.redirect('/admin/classes/'));

  router.post('/admin/sections/add/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const name = String(req.body.name || '').trim();
    const class_group_id = parseInt(req.body.class_group, 10);
    if (name && class_group_id) {
      const id = store.nextId('section');
      store.sections.push({ id, name, class_group_id, created_at: new Date() });
      addFlash(req, 'success', 'Section added successfully!');
    }
    res.redirect('/admin/classes/');
  });

  router.post('/admin/sections/delete/:section_id/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.section_id);
    store.sections = store.sections.filter((s) => s.id !== id);
    addFlash(req, 'success', 'Section deleted successfully!');
    res.redirect('/admin/classes/');
  });

  router.get('/admin/subjects/', requireAdmin, (_req, res) => res.redirect('/admin/classes/'));

  router.post('/admin/subjects/add/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const name = String(req.body.name || '').trim();
    const code = String(req.body.code || '').trim();
    const class_group_id = parseInt(req.body.class_group, 10);
    if (name && code && class_group_id) {
      const id = store.nextId('subject');
      store.subjects.push({ id, name, code, class_group_id, created_at: new Date() });
      addFlash(req, 'success', 'Subject added successfully!');
    }
    res.redirect('/admin/classes/');
  });

  router.post('/admin/subjects/delete/:subject_id/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.subject_id);
    store.subjects = store.subjects.filter((s) => s.id !== id);
    addFlash(req, 'success', 'Subject deleted successfully!');
    res.redirect('/admin/classes/');
  });

  // ----- Admin Attendance Reports -----

  function filterAdminAttendance(filters: {
    date_from?: string;
    date_to?: string;
    class_id?: string;
    section_id?: string;
    subject_id?: string;
  }) {
    let records = [...store.attendances];
    if (filters.date_from) records = records.filter((r) => r.date >= filters.date_from!);
    if (filters.date_to) records = records.filter((r) => r.date <= filters.date_to!);
    if (filters.class_id) records = records.filter((r) => String(r.class_group_id) === String(filters.class_id));
    if (filters.section_id) records = records.filter((r) => String(r.section_id) === String(filters.section_id));
    if (filters.subject_id) records = records.filter((r) => String(r.subject_id) === String(filters.subject_id));
    records.sort((a, b) => b.date.localeCompare(a.date));
    return records;
  }

  router.get('/admin/attendance/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const today = new Date().toISOString().split('T')[0];
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0];
    const date_from = req.query.date_from !== undefined ? String(req.query.date_from) : weekAgo;
    const date_to = req.query.date_to !== undefined ? String(req.query.date_to) : today;
    const class_id = String(req.query.class || '');
    const section_id = String(req.query.section || '');
    const subject_id = String(req.query.subject || '');

    req.session.attendanceFilters = { date_from, date_to, class_id, section_id, subject_id };

    const filtered = filterAdminAttendance(req.session.attendanceFilters).map((r) => {
      const student = store.getStudentById(r.student_id);
      return {
        ...r,
        student_name: student?.name || '-',
        student_roll: student?.roll_number || '-',
        class_name: store.getClassById(r.class_group_id)?.name || '-',
        section_name: store.getSectionById(r.section_id)?.name || '-',
        subject_name: store.getSubjectById(r.subject_id)?.name || '-',
      };
    });

    const pageObj = paginate(filtered, req.query.page, 50);

    res.render('admin/attendance', {
      urlName: 'admin_attendance',
      records: pageObj,
      classes: store.classes,
      sections: store.sections,
      subjects: store.subjects,
      date_from,
      date_to,
      selected_class: class_id,
      selected_section: section_id,
      selected_subject: subject_id,
    });
  });

  router.get('/admin/attendance/pdf/', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const filters = req.session.attendanceFilters || {};
    const records = filterAdminAttendance(filters);
    const className = filters.class_id ? store.getClassById(parseInt(filters.class_id, 10))?.name || 'All' : 'All';
    const sectionName = filters.section_id ? store.getSectionById(parseInt(filters.section_id, 10))?.name || 'All' : 'All';
    const subjectName = filters.subject_id ? store.getSubjectById(parseInt(filters.subject_id, 10))?.name || 'All' : 'All';

    const pdf = await generateAttendancePdf(
      records,
      className,
      sectionName,
      subjectName,
      filters.date_from || '',
      filters.date_to || ''
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="attendance_report.pdf"');
    res.send(pdf);
  });

  router.get('/admin/attendance/excel/', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const filters = req.session.attendanceFilters || {};
    const records = filterAdminAttendance(filters);
    const buf = await exportAttendanceExcel(records);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="attendance_report.xlsx"');
    res.send(buf);
  });

  // ----- Fee Management (Admin) -----

  router.get('/admin/fees/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const search = String(req.query.search || '').trim();
    const statusFilter = String(req.query.status || '').trim();

    let list = store.fees
      .map((f) => {
        const student = store.getStudentById(f.student_id);
        return {
          ...f,
          student_name: student?.name || '-',
          student_roll: student?.roll_number || '-',
        };
      })
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());

    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (f) => f.student_name.toLowerCase().includes(q) || f.student_roll.toLowerCase().includes(q)
      );
    }
    if (statusFilter) {
      list = list.filter((f) => f.payment_status === statusFilter);
    }

    const summary = {
      total: list.reduce((s, f) => s + f.total_fee, 0),
      paid: list.reduce((s, f) => s + f.paid_fee, 0),
      due: list.reduce((s, f) => s + f.due_fee, 0),
    };

    const pageObj = paginate(list, req.query.page, 20);

    res.render('admin/fees', {
      urlName: 'admin_fees',
      fees: pageObj,
      summary,
      search,
      status_filter: statusFilter,
      status_choices: [
        ['paid', 'Paid'],
        ['partial', 'Partial'],
        ['pending', 'Pending'],
        ['overdue', 'Overdue'],
      ],
    });
  });

  router.get('/admin/fees/add/', requireAdmin, (_req: AuthedRequest, res: Response) => {
    res.render('admin/fee_form', {
      urlName: 'admin_add_fee',
      title: 'Add Fee Record',
      students: store.students,
    });
  });

  router.post('/admin/fees/add/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const student_id = parseInt(req.body.student, 10);
    const total_fee = parseFloat(req.body.total_fee) || 0;
    const due_date = req.body.due_date ? String(req.body.due_date) : null;
    const student = store.getStudentById(student_id);

    if (student && total_fee > 0) {
      const id = store.nextId('fee');
      const now = new Date();
      store.fees.push({
        id,
        student_id,
        total_fee,
        paid_fee: 0,
        due_fee: total_fee,
        payment_status: 'pending',
        payment_date: null,
        due_date,
        remarks: '',
        created_at: now,
        updated_at: now,
      });
      store.logAudit(req.currentUser!.id, 'Create', 'Fee', id, `Added fee for ${student.name}`, req.ip || '');
      addFlash(req, 'success', 'Fee record added successfully!');
    }
    res.redirect('/admin/fees/');
  });

  router.get('/admin/fees/pay/:fee_id/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.fee_id);
    const fee = store.fees.find((f) => f.id === id);
    if (!fee) {
      addFlash(req, 'danger', 'Fee record not found.');
      res.redirect('/admin/fees/');
      return;
    }
    const student = store.getStudentById(fee.student_id);
    const cls = student ? store.getClassById(student.class_group_id) : undefined;
    const sec = student ? store.getSectionById(student.section_id) : undefined;

    res.render('admin/fee_payment', {
      urlName: 'admin_pay_fee',
      fee,
      student,
      className: cls?.name || '-',
      sectionName: sec?.name || '-',
      pending: fee.due_fee,
    });
  });

  router.post('/admin/fees/pay/:fee_id/', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.fee_id);
    const fee = store.fees.find((f) => f.id === id);
    if (!fee) {
      addFlash(req, 'danger', 'Fee record not found.');
      res.redirect('/admin/fees/');
      return;
    }
    const amount = parseFloat(req.body.amount) || 0;
    const payment_method = String(req.body.payment_method || 'cash');
    const student = store.getStudentById(fee.student_id);

    if (amount <= 0) {
      addFlash(req, 'danger', 'Payment amount must be greater than zero.');
      res.redirect(`/admin/fees/pay/${id}/`);
      return;
    }

    const receipt_number = store.generateReceiptNumber();
    const payId = store.nextId('feePayment');
    store.feePayments.push({
      id: payId,
      fee_id: fee.id,
      amount,
      payment_date: new Date(),
      payment_method,
      receipt_number,
      remarks: '',
    });

    fee.paid_fee += amount;
    fee.payment_date = new Date().toISOString().split('T')[0];
    store.recalculateFee(fee);

    store.logAudit(
      req.currentUser!.id,
      'Payment',
      'Fee',
      fee.id,
      `Payment of $${amount} received from ${student?.name || 'Student'}`,
      req.ip || ''
    );
    addFlash(req, 'success', `Payment of $${amount} recorded successfully! Receipt: ${receipt_number}`);
    res.redirect('/admin/fees/');
  });

  router.get('/admin/fees/receipt/:payment_id/', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.payment_id);
    const payment = store.feePayments.find((p) => p.id === id);
    if (!payment) {
      res.status(404).send('Receipt not found');
      return;
    }
    const pdf = await generateFeeReceiptPdf(payment);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="receipt_${payment.receipt_number}.pdf"`);
    res.send(pdf);
  });

  router.get('/admin/fees/report/pdf/', requireAdmin, async (_req: AuthedRequest, res: Response) => {
    const pdf = await generateFeeReportPdf(store.fees);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="fee_report.pdf"');
    res.send(pdf);
  });

  router.get('/admin/fees/report/excel/', requireAdmin, async (_req: AuthedRequest, res: Response) => {
    const buf = await exportFeeExcel(store.fees);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="fee_report.xlsx"');
    res.send(buf);
  });

  // ==================== TEACHER VIEWS ====================

  router.get('/teacher/dashboard/', requireTeacher, (req: AuthedRequest, res: Response) => {
    const teacher = req.currentTeacher!;
    const today = new Date().toISOString().split('T')[0];

    const todayAttendance = teacher.assigned_class_id
      ? store.attendances.filter((a) => a.class_group_id === teacher.assigned_class_id && a.date === today)
      : [];

    const totalToday = todayAttendance.length;
    const presentToday = todayAttendance.filter((a) => a.status === 'present').length;

    const myAssignments = store.assignments.filter((a) => a.teacher_id === teacher.id);
    const pendingAssignments = myAssignments.filter((a) => a.due_date >= today).length;
    const totalAssignments = myAssignments.length;

    const myAssignmentIds = new Set(myAssignments.map((a) => a.id));
    const recentSubmissions = store.submissions
      .filter((s) => myAssignmentIds.has(s.assignment_id) && !s.is_evaluated)
      .slice(0, 5)
      .map((s) => ({
        ...s,
        student_name: store.getStudentById(s.student_id)?.name || '-',
        assignment_title: store.assignments.find((a) => a.id === s.assignment_id)?.title || '-',
      }));

    res.render('teacher/dashboard', {
      urlName: 'teacher_dashboard',
      teacher,
      total_today: totalToday,
      present_today: presentToday,
      pending_assignments: pendingAssignments,
      total_assignments: totalAssignments,
      recent_submissions: recentSubmissions,
      today: formatDateReadable(today),
    });
  });

  router.get('/teacher/attendance/', requireTeacher, (req: AuthedRequest, res: Response) => {
    res.render('teacher/attendance', {
      urlName: 'teacher_attendance',
      classes: store.classes,
      sections: store.sections,
      subjects: store.subjects,
      teacher: req.currentTeacher!,
    });
  });

  router.post('/teacher/attendance/mark/', requireTeacher, (req: AuthedRequest, res: Response) => {
    const teacher = req.currentTeacher!;
    const class_id = parseInt(req.body.class_group, 10);
    const section_id = parseInt(req.body.section, 10);
    const subject_id = parseInt(req.body.subject, 10);
    const attendance_date = String(req.body.date || '');

    const students = store.students.filter(
      (s) => s.class_group_id === class_id && s.section_id === section_id
    );

    if (students.length === 0) {
      addFlash(req, 'warning', 'No students found for the selected class and section.');
      res.redirect('/teacher/attendance/');
      return;
    }

    let markedCount = 0;
    const now = new Date();
    for (const student of students) {
      const status = req.body[`status_${student.id}`] as AttendanceStatus | undefined;
      if (status && ['present', 'absent', 'leave'].includes(status)) {
        const existing = store.attendances.find(
          (a) => a.student_id === student.id && a.subject_id === subject_id && a.date === attendance_date
        );
        if (existing) {
          existing.status = status;
          existing.class_group_id = class_id;
          existing.section_id = section_id;
          existing.marked_by_id = teacher.id;
          existing.updated_at = now;
        } else {
          store.attendances.push({
            id: store.nextId('attendance'),
            student_id: student.id,
            subject_id,
            class_group_id: class_id,
            section_id,
            date: attendance_date,
            status,
            marked_by_id: teacher.id,
            remarks: '',
            created_at: now,
            updated_at: now,
          });
        }
        markedCount += 1;
      }
    }

    store.logAudit(
      req.currentUser!.id,
      'Mark Attendance',
      'Attendance',
      null,
      `Marked attendance for ${markedCount} students on ${attendance_date}`,
      req.ip || ''
    );
    addFlash(req, 'success', `Attendance marked for ${markedCount} students!`);
    res.redirect('/teacher/attendance/');
  });

  router.get('/teacher/attendance/view/', requireTeacher, (req: AuthedRequest, res: Response) => {
    const teacher = req.currentTeacher!;
    const selectedDate = String(req.query.date || new Date().toISOString().split('T')[0]);
    const section_id = String(req.query.section || '');
    const subject_id = String(req.query.subject || '');

    let records = teacher.assigned_class_id
      ? store.attendances.filter(
          (a) => a.class_group_id === teacher.assigned_class_id && a.date === selectedDate
        )
      : [];

    if (section_id) records = records.filter((r) => String(r.section_id) === section_id);
    if (subject_id) records = records.filter((r) => String(r.subject_id) === subject_id);

    const viewRecords = records.map((r) => {
      const student = store.getStudentById(r.student_id);
      return {
        ...r,
        student_name: student?.name || '-',
        student_roll: student?.roll_number || '-',
        section_name: store.getSectionById(r.section_id)?.name || '-',
        subject_name: store.getSubjectById(r.subject_id)?.name || '-',
      };
    });

    res.render('teacher/view_attendance', {
      urlName: 'teacher_view_attendance',
      records: viewRecords,
      sections: teacher.assigned_class_id
        ? store.sections.filter((s) => s.class_group_id === teacher.assigned_class_id)
        : [],
      subjects: teacher.assigned_class_id
        ? store.subjects.filter((s) => s.class_group_id === teacher.assigned_class_id)
        : [],
      selected_date: selectedDate,
      selected_section: section_id,
      selected_subject: subject_id,
    });
  });

  // ----- Teacher Assignment Management -----

  router.get('/teacher/assignments/', requireTeacher, (req: AuthedRequest, res: Response) => {
    const teacher = req.currentTeacher!;
    const list = store.assignments
      .filter((a) => a.teacher_id === teacher.id)
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
      .map((a) => ({
        ...a,
        subject_name: store.getSubjectById(a.subject_id)?.name || '-',
        assigned_class_names: a.assigned_class_ids
          .map((cid) => store.getClassById(cid)?.name)
          .filter(Boolean),
      }));

    res.render('teacher/assignments', {
      urlName: 'teacher_assignments',
      assignments: list,
    });
  });

  router.get('/teacher/assignments/add/', requireTeacher, (_req: AuthedRequest, res: Response) => {
    res.render('teacher/assignment_form', {
      urlName: 'teacher_add_assignment',
      title: 'Create Assignment',
      assignment: null,
      subjects: store.subjects,
      classes: store.classes,
      sections: store.sections,
    });
  });

  router.post(
    '/teacher/assignments/add/',
    requireTeacher,
    upload.single('file'),
    (req: AuthedRequest, res: Response) => {
      const teacher = req.currentTeacher!;
      const title = String(req.body.title || '').trim();
      const description = String(req.body.description || '').trim();
      const subject_id = parseInt(req.body.subject, 10);
      const rawClasses = req.body.assigned_classes;
      const assigned_class_ids = Array.isArray(rawClasses)
        ? rawClasses.map((v: string) => parseInt(v, 10)).filter((n: number) => !isNaN(n))
        : rawClasses
        ? [parseInt(rawClasses, 10)].filter((n: number) => !isNaN(n))
        : [];
      const rawSections = req.body.assigned_sections;
      const assigned_section_ids = Array.isArray(rawSections)
        ? rawSections.map((v: string) => parseInt(v, 10)).filter((n: number) => !isNaN(n))
        : rawSections
        ? [parseInt(rawSections, 10)].filter((n: number) => !isNaN(n))
        : [];
      const due_date = String(req.body.due_date || '');
      const max_marks = parseInt(req.body.max_marks, 10) || 100;

      const id = store.nextId('assignment');
      const now = new Date();
      store.assignments.push({
        id,
        teacher_id: teacher.id,
        title,
        description,
        subject_id,
        assigned_class_ids,
        assigned_section_ids,
        due_date,
        max_marks,
        file: req.file ? `/media/${req.file.filename}` : null,
        created_at: now,
        updated_at: now,
      });

      store.logAudit(req.currentUser!.id, 'Create', 'Assignment', id, `Created assignment ${title}`, req.ip || '');
      addFlash(req, 'success', 'Assignment created successfully!');
      res.redirect('/teacher/assignments/');
    }
  );

  router.get('/teacher/assignments/edit/:assignment_id/', requireTeacher, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.assignment_id);
    const assignment = store.assignments.find((a) => a.id === id && a.teacher_id === req.currentTeacher!.id);
    if (!assignment) {
      addFlash(req, 'danger', 'Assignment not found.');
      res.redirect('/teacher/assignments/');
      return;
    }
    res.render('teacher/assignment_form', {
      urlName: 'teacher_edit_assignment',
      title: 'Edit Assignment',
      assignment,
      subjects: store.subjects,
      classes: store.classes,
      sections: store.sections,
    });
  });

  router.post(
    '/teacher/assignments/edit/:assignment_id/',
    requireTeacher,
    upload.single('file'),
    (req: AuthedRequest, res: Response) => {
      const id = paramInt(req.params.assignment_id);
      const assignment = store.assignments.find((a) => a.id === id && a.teacher_id === req.currentTeacher!.id);
      if (!assignment) {
        addFlash(req, 'danger', 'Assignment not found.');
        res.redirect('/teacher/assignments/');
        return;
      }

      assignment.title = String(req.body.title || assignment.title).trim();
      assignment.description = String(req.body.description || '').trim();
      assignment.subject_id = parseInt(req.body.subject, 10) || assignment.subject_id;
      const rawClasses = req.body.assigned_classes;
      assignment.assigned_class_ids = Array.isArray(rawClasses)
        ? rawClasses.map((v: string) => parseInt(v, 10)).filter((n: number) => !isNaN(n))
        : rawClasses
        ? [parseInt(rawClasses, 10)].filter((n: number) => !isNaN(n))
        : [];
      const rawSections = req.body.assigned_sections;
      assignment.assigned_section_ids = Array.isArray(rawSections)
        ? rawSections.map((v: string) => parseInt(v, 10)).filter((n: number) => !isNaN(n))
        : rawSections
        ? [parseInt(rawSections, 10)].filter((n: number) => !isNaN(n))
        : [];
      assignment.due_date = String(req.body.due_date || assignment.due_date);
      assignment.max_marks = parseInt(req.body.max_marks, 10) || assignment.max_marks;
      if (req.file) {
        assignment.file = `/media/${req.file.filename}`;
      }
      assignment.updated_at = new Date();

      addFlash(req, 'success', 'Assignment updated successfully!');
      res.redirect('/teacher/assignments/');
    }
  );

  router.post('/teacher/assignments/delete/:assignment_id/', requireTeacher, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.assignment_id);
    store.assignments = store.assignments.filter((a) => !(a.id === id && a.teacher_id === req.currentTeacher!.id));
    store.submissions = store.submissions.filter((s) => s.assignment_id !== id);
    addFlash(req, 'success', 'Assignment deleted successfully!');
    res.redirect('/teacher/assignments/');
  });

  router.get('/teacher/assignments/evaluate/:assignment_id/', requireTeacher, (req: AuthedRequest, res: Response) => {
    const id = paramInt(req.params.assignment_id);
    const assignment = store.assignments.find((a) => a.id === id && a.teacher_id === req.currentTeacher!.id);
    if (!assignment) {
      addFlash(req, 'danger', 'Assignment not found.');
      res.redirect('/teacher/assignments/');
      return;
    }

    const subs = store.submissions
      .filter((s) => s.assignment_id === assignment.id)
      .map((s) => {
        const student = store.getStudentById(s.student_id);
        return {
          ...s,
          student_name: student?.name || '-',
          student_roll: student?.roll_number || '-',
        };
      });

    const evaluated = subs.filter((s) => s.is_evaluated).length;
    const pending = subs.filter((s) => !s.is_evaluated).length;

    res.render('teacher/evaluate', {
      urlName: 'teacher_evaluate_assignment',
      assignment: {
        ...assignment,
        subject_name: store.getSubjectById(assignment.subject_id)?.name || '-',
      },
      submissions: subs,
      evaluated,
      pending,
      total: subs.length,
    });
  });

  router.get(
    '/teacher/assignments/evaluate-submission/:submission_id/',
    requireTeacher,
    (req: AuthedRequest, res: Response) => {
      const id = paramInt(req.params.submission_id);
      const submission = store.submissions.find((s) => s.id === id);
      const assignment = submission ? store.assignments.find((a) => a.id === submission.assignment_id) : undefined;
      if (!submission || !assignment || assignment.teacher_id !== req.currentTeacher!.id) {
        addFlash(req, 'danger', 'Submission not found.');
        res.redirect('/teacher/assignments/');
        return;
      }
      const student = store.getStudentById(submission.student_id);

      res.render('teacher/evaluate_submission', {
        urlName: 'teacher_evaluate_submission',
        submission: {
          ...submission,
          student_name: student?.name || '-',
          student_roll: student?.roll_number || '-',
        },
        assignment: {
          ...assignment,
          subject_name: store.getSubjectById(assignment.subject_id)?.name || '-',
        },
      });
    }
  );

  router.post(
    '/teacher/assignments/evaluate-submission/:submission_id/',
    requireTeacher,
    (req: AuthedRequest, res: Response) => {
      const id = paramInt(req.params.submission_id);
      const submission = store.submissions.find((s) => s.id === id);
      const assignment = submission ? store.assignments.find((a) => a.id === submission.assignment_id) : undefined;
      if (!submission || !assignment || assignment.teacher_id !== req.currentTeacher!.id) {
        addFlash(req, 'danger', 'Submission not found.');
        res.redirect('/teacher/assignments/');
        return;
      }

      submission.marks = parseInt(req.body.marks, 10) || 0;
      submission.remarks = String(req.body.remarks || '').trim();
      submission.feedback = String(req.body.feedback || '').trim();
      submission.is_evaluated = true;
      submission.updated_at = new Date();

      addFlash(req, 'success', 'Submission evaluated successfully!');
      res.redirect(`/teacher/assignments/evaluate/${assignment.id}/`);
    }
  );

  // ==================== STUDENT VIEWS ====================

  router.get('/student/dashboard/', requireStudent, (req: AuthedRequest, res: Response) => {
    const student = req.currentStudent!;
    const attendanceStats = store.getAttendanceStats(student.id);
    const subjectWise = store.getSubjectWiseAttendance(student);
    const monthly = store.getMonthlyAttendance(student);
    const today = new Date().toISOString().split('T')[0];

    const pendingAssignments = store.assignments.filter(
      (a) =>
        student.class_group_id !== null &&
        student.section_id !== null &&
        a.assigned_class_ids.includes(student.class_group_id) &&
        a.assigned_section_ids.includes(student.section_id) &&
        a.due_date >= today &&
        !store.submissions.some((s) => s.assignment_id === a.id && s.student_id === student.id)
    ).length;

    const studentFees = store.fees
      .filter((f) => f.student_id === student.id)
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
    const fee = studentFees[0] || null;

    res.render('student/dashboard', {
      urlName: 'student_dashboard',
      student,
      attendance_stats: attendanceStats,
      subject_wise: subjectWise,
      monthly_dates: JSON.stringify(monthly.dates),
      monthly_statuses: JSON.stringify(monthly.statuses),
      monthly_label: monthly.month,
      pending_assignments: pendingAssignments,
      fee,
    });
  });

  router.get('/student/attendance/', requireStudent, (req: AuthedRequest, res: Response) => {
    const student = req.currentStudent!;
    const subjectId = String(req.query.subject || '');
    const subjectWise = store.getSubjectWiseAttendance(student);
    const monthly = store.getMonthlyAttendance(student);

    let records = store.attendances.filter((a) => a.student_id === student.id);
    if (subjectId) {
      records = records.filter((a) => String(a.subject_id) === subjectId);
    }
    records = records
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 60);

    const viewRecords = records.map((r) => ({
      ...r,
      subject_name: store.getSubjectById(r.subject_id)?.name || '-',
    }));

    res.render('student/attendance', {
      urlName: 'student_attendance',
      subject_wise: subjectWise,
      records: viewRecords,
      monthly_dates: JSON.stringify(monthly.dates),
      monthly_statuses: JSON.stringify(monthly.statuses),
      monthly_label: monthly.month,
      subjects: store.subjects.filter((s) => s.class_group_id === student.class_group_id),
      selected_subject: subjectId,
    });
  });

  router.get('/student/assignments/', requireStudent, (req: AuthedRequest, res: Response) => {
    const student = req.currentStudent!;
    const today = new Date().toISOString().split('T')[0];

    const list = store.assignments
      .filter(
        (a) =>
          student.class_group_id !== null &&
          student.section_id !== null &&
          a.assigned_class_ids.includes(student.class_group_id) &&
          a.assigned_section_ids.includes(student.section_id)
      )
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
      .map((a) => {
        const sub = store.submissions.find((s) => s.assignment_id === a.id && s.student_id === student.id) || null;
        return {
          ...a,
          subject_name: store.getSubjectById(a.subject_id)?.name || '-',
          teacher_name: store.getTeacherById(a.teacher_id)?.name || '-',
          is_overdue: a.due_date < today,
          submission: sub,
        };
      });

    res.render('student/assignments', {
      urlName: 'student_assignments',
      assignments: list,
    });
  });

  router.get('/student/assignments/submit/:assignment_id/', requireStudent, (req: AuthedRequest, res: Response) => {
    const student = req.currentStudent!;
    const id = paramInt(req.params.assignment_id);
    const assignment = store.assignments.find(
      (a) =>
        a.id === id &&
        student.class_group_id !== null &&
        student.section_id !== null &&
        a.assigned_class_ids.includes(student.class_group_id) &&
        a.assigned_section_ids.includes(student.section_id)
    );
    if (!assignment) {
      addFlash(req, 'danger', 'Assignment not found.');
      res.redirect('/student/assignments/');
      return;
    }

    const existing = store.submissions.find((s) => s.assignment_id === id && s.student_id === student.id);
    if (existing && existing.is_evaluated) {
      addFlash(req, 'warning', 'This assignment has already been evaluated.');
      res.redirect('/student/assignments/');
      return;
    }

    res.render('student/submit_assignment', {
      urlName: 'student_submit_assignment',
      assignment: {
        ...assignment,
        subject_name: store.getSubjectById(assignment.subject_id)?.name || '-',
      },
    });
  });

  router.post(
    '/student/assignments/submit/:assignment_id/',
    requireStudent,
    upload.single('file'),
    (req: AuthedRequest, res: Response) => {
      const student = req.currentStudent!;
      const id = paramInt(req.params.assignment_id);
      const assignment = store.assignments.find((a) => a.id === id);
      if (!assignment || !req.file) {
        addFlash(req, 'danger', 'Please attach a valid file to submit.');
        res.redirect('/student/assignments/');
        return;
      }

      const ext = path.extname(req.file.originalname).toLowerCase();
      const allowed = ['.pdf', '.docx', '.doc', '.jpg', '.jpeg', '.png'];
      if (!allowed.includes(ext)) {
        addFlash(req, 'danger', 'Invalid file type. Allowed: PDF, DOCX, Images');
        res.redirect('/student/assignments/');
        return;
      }

      const existing = store.submissions.find((s) => s.assignment_id === id && s.student_id === student.id);
      const now = new Date();
      if (existing) {
        existing.uploaded_file = `/media/${req.file.filename}`;
        existing.submission_date = now;
        existing.is_evaluated = false;
        existing.updated_at = now;
      } else {
        store.submissions.push({
          id: store.nextId('submission'),
          assignment_id: id,
          student_id: student.id,
          uploaded_file: `/media/${req.file.filename}`,
          submission_date: now,
          marks: null,
          remarks: '',
          feedback: '',
          is_evaluated: false,
          updated_at: now,
        });
      }

      store.logAudit(
        req.currentUser!.id,
        'Submit',
        'Submission',
        assignment.id,
        `${student.name} submitted ${assignment.title}`,
        req.ip || ''
      );
      addFlash(req, 'success', 'Assignment submitted successfully!');
      res.redirect('/student/assignments/');
    }
  );

  router.get('/student/fees/', requireStudent, (req: AuthedRequest, res: Response) => {
    const student = req.currentStudent!;
    const fees = store.fees
      .filter((f) => f.student_id === student.id)
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
      .map((f) => ({
        ...f,
        payments: store.feePayments.filter((p) => p.fee_id === f.id),
      }));

    res.render('student/fees', {
      urlName: 'student_fees',
      fees,
    });
  });

  router.get('/student/fees/receipt/:payment_id/', requireStudent, async (req: AuthedRequest, res: Response) => {
    const student = req.currentStudent!;
    const id = paramInt(req.params.payment_id);
    const payment = store.feePayments.find((p) => p.id === id);
    const fee = payment ? store.fees.find((f) => f.id === payment.fee_id && f.student_id === student.id) : undefined;
    if (!payment || !fee) {
      res.status(404).send('Receipt not found');
      return;
    }
    const pdf = await generateFeeReceiptPdf(payment);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="receipt_${payment.receipt_number}.pdf"`);
    res.send(pdf);
  });

  router.get('/student/profile/', requireStudent, (req: AuthedRequest, res: Response) => {
    const student = req.currentStudent!;
    res.render('student/profile', {
      urlName: 'student_profile',
      student: {
        ...student,
        class_group_name: store.getClassById(student.class_group_id)?.name || '-',
        section_name: store.getSectionById(student.section_id)?.name || '-',
      },
    });
  });

  router.post(
    '/student/profile/update-photo/',
    requireStudent,
    upload.single('profile_photo'),
    (req: AuthedRequest, res: Response) => {
      if (req.file) {
        req.currentStudent!.profile_photo = `/media/${req.file.filename}`;
        req.currentStudent!.updated_at = new Date();
        addFlash(req, 'success', 'Profile photo updated successfully!');
      }
      res.redirect('/student/profile/');
    }
  );

  // ==================== AJAX Endpoints ====================

  router.get('/ajax/get-sections/', (req: Request, res: Response) => {
    const classId = parseInt(String(req.query.class_id || ''), 10);
    const sections = store.sections
      .filter((s) => s.class_group_id === classId)
      .map((s) => ({ id: s.id, name: s.name }));
    res.json(sections);
  });

  router.get('/ajax/get-students/', (req: Request, res: Response) => {
    const classId = parseInt(String(req.query.class_id || ''), 10);
    const sectionId = parseInt(String(req.query.section_id || ''), 10);
    const students = store.students
      .filter((s) => s.class_group_id === classId && s.section_id === sectionId)
      .map((s) => ({ id: s.id, name: s.name, roll_number: s.roll_number }));
    res.json(students);
  });

  return router;
}
