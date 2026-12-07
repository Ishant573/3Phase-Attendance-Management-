from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.models import User
from django.contrib.auth.decorators import login_required
from django.views.decorators.csrf import ensure_csrf_cookie
from django.contrib import messages
from django.http import JsonResponse, HttpResponse
from django.db.models import Q, Count, Sum
from django.utils import timezone
from django.core.paginator import Paginator
from datetime import datetime, date, timedelta
import json
import os

from .models import (
    Student, Teacher, Class, Section, Subject,
    Attendance, Assignment, Submission, Fee, FeePayment, AuditLog
)
from .forms import (
    LoginForm, ChangePasswordForm,
    StudentForm, TeacherForm, ClassForm, SectionForm, SubjectForm,
    AttendanceForm, AssignmentForm, SubmissionEvaluationForm,
    FeeForm, FeePaymentForm
)
from .decorators import admin_required, teacher_required, student_required
from .utils import (
    generate_attendance_pdf, generate_fee_report_pdf, generate_fee_receipt,
    export_attendance_excel, export_fee_excel,
    get_attendance_stats, get_subject_wise_attendance, get_monthly_attendance,
    generate_receipt_number
)


# ==================== Helper Functions ====================

def log_audit(request, action, model_name, object_id=None, details=''):
    """Create an audit log entry"""
    AuditLog.objects.create(
        user=request.user if request.user.is_authenticated else None,
        action=action,
        model_name=model_name,
        object_id=object_id,
        details=details,
        ip_address=request.META.get('REMOTE_ADDR')
    )


def get_role_context(request):
    """Get role-based context for templates"""
    context = {}
    if request.user.is_authenticated:
        if request.user.is_superuser:
            context['is_admin'] = True
            # Admin can see all portals
            teacher = Teacher.objects.first()
            if teacher:
                context['is_teacher'] = True
                context['teacher'] = teacher
            student = Student.objects.first()
            if student:
                context['is_student'] = True
                context['student'] = student
        else:
            try:
                teacher = Teacher.objects.get(user=request.user)
                context['is_teacher'] = True
                context['teacher'] = teacher
            except Teacher.DoesNotExist:
                pass
            try:
                student = Student.objects.get(user=request.user)
                context['is_student'] = True
                context['student'] = student
            except Student.DoesNotExist:
                pass
    return context


# ==================== Authentication Views ====================

@ensure_csrf_cookie
def home(request):
    """Home page"""
    if request.user.is_authenticated:
        return redirect('dashboard')
    return render(request, 'index.html')


@ensure_csrf_cookie
def login_view(request):
    """Handle user login"""
    if request.user.is_authenticated:
        return redirect('dashboard')

    if request.method == 'POST':
        form = LoginForm(request.POST)
        if form.is_valid():
            username = form.cleaned_data['username']
            password = form.cleaned_data['password']
            user = authenticate(request, username=username, password=password)
            if user is not None:
                login(request, user)
                log_audit(request, 'Login', 'User', user.id, f'User {username} logged in')
                messages.success(request, f'Welcome back, {user.username}!')
                return redirect('dashboard')
            else:
                messages.error(request, 'Invalid username or password.')
        else:
            messages.error(request, 'Please correct the errors below.')
    else:
        form = LoginForm()

    return render(request, 'login.html', {'form': form})


def logout_view(request):
    """Handle user logout"""
    log_audit(request, 'Logout', 'User', request.user.id if request.user.is_authenticated else None)
    logout(request)
    messages.info(request, 'You have been logged out successfully.')
    return redirect('login')


def forgot_password(request):
    """Handle forgot password"""
    if request.method == 'POST':
        email = request.POST.get('email')
        try:
            user = User.objects.get(email=email)
            # In production, send actual email
            messages.success(request, f'Password reset link sent to {email}')
            log_audit(request, 'Password Reset Request', 'User', user.id)
        except User.DoesNotExist:
            messages.error(request, 'No account found with this email address.')
    return render(request, 'forgot_password.html')


@login_required
def change_password(request):
    """Handle password change"""
    if request.method == 'POST':
        form = ChangePasswordForm(request.POST)
        if form.is_valid():
            if request.user.check_password(form.cleaned_data['old_password']):
                request.user.set_password(form.cleaned_data['new_password'])
                request.user.save()
                update_session_auth_hash(request, request.user)
                log_audit(request, 'Password Changed', 'User', request.user.id)
                messages.success(request, 'Password changed successfully!')
                return redirect('dashboard')
            else:
                messages.error(request, 'Current password is incorrect.')
    else:
        form = ChangePasswordForm()
    return render(request, 'change_password.html', {'form': form})


@login_required
def dashboard_redirect(request):
    """Redirect users to their respective dashboards"""
    if request.user.is_superuser:
        return redirect('admin_dashboard')
    try:
        Teacher.objects.get(user=request.user)
        return redirect('teacher_dashboard')
    except Teacher.DoesNotExist:
        pass
    try:
        Student.objects.get(user=request.user)
        return redirect('student_dashboard')
    except Student.DoesNotExist:
        pass
    return redirect('admin_dashboard')


# ==================== ADMIN VIEWS ====================

@login_required
@admin_required
def admin_dashboard(request):
    """Admin dashboard with analytics"""
    total_students = Student.objects.count()
    total_teachers = Teacher.objects.count()
    total_classes = Class.objects.count()
    total_attendance = Attendance.objects.count()

    # Fee summary
    fee_summary = Fee.objects.aggregate(
        total=Sum('total_fee'),
        paid=Sum('paid_fee'),
        due=Sum('due_fee')
    )

    # Recent activities
    recent_activities = AuditLog.objects.order_by('-created_at')[:10]

    # Attendance percentage
    attended = Attendance.objects.filter(status='present').count()
    attendance_pct = round((attended / total_attendance * 100), 1) if total_attendance > 0 else 0

    # Fee collection data for charts
    fee_data = Fee.objects.values('payment_status').annotate(count=Count('id'))

    context = {
        'total_students': total_students,
        'total_teachers': total_teachers,
        'total_classes': total_classes,
        'attendance_pct': attendance_pct,
        'total_fee': fee_summary['total'] or 0,
        'paid_fee': fee_summary['paid'] or 0,
        'due_fee': fee_summary['due'] or 0,
        'recent_activities': recent_activities,
        'fee_data': json.dumps(list(fee_data)),
    }
    context.update(get_role_context(request))
    return render(request, 'admin/dashboard.html', context)


# ----- Student Management -----

@login_required
@admin_required
def admin_students(request):
    """List all students with search"""
    search_query = request.GET.get('search', '')
    students = Student.objects.all().select_related('class_group', 'section')

    if search_query:
        students = students.filter(
            Q(name__icontains=search_query) |
            Q(roll_number__icontains=search_query) |
            Q(class_group__name__icontains=search_query) |
            Q(section__name__icontains=search_query)
        )

    paginator = Paginator(students, 20)
    page_number = request.GET.get('page')
    page_obj = paginator.get_page(page_number)

    context = {
        'students': page_obj,
        'search_query': search_query,
    }
    context.update(get_role_context(request))
    return render(request, 'admin/students.html', context)


@login_required
@admin_required
def admin_add_student(request):
    """Add a new student"""
    if request.method == 'POST':
        form = StudentForm(request.POST, request.FILES)
        if form.is_valid():
            student = form.save()
            # Create user account
            username = f"STU{student.roll_number[-6:]}"
            password = f"stu@{student.roll_number[-4:]}"
            user = User.objects.create_user(
                username=username,
                email=student.email,
                password=password,
                first_name=student.name.split()[0] if student.name.split() else student.name
            )
            student.user = user
            student.save()
            log_audit(request, 'Create', 'Student', student.id, f'Created student {student.name}')
            messages.success(request, f'Student added! Username: {username}, Password: {password}')
            return redirect('admin_students')
        else:
            messages.error(request, 'Please correct the errors below.')
    else:
        form = StudentForm()
    context = {'form': form, 'title': 'Add Student'}
    context.update(get_role_context(request))
    return render(request, 'admin/student_form.html', context)


@login_required
@admin_required
def admin_edit_student(request, student_id):
    """Edit student details"""
    student = get_object_or_404(Student, id=student_id)
    if request.method == 'POST':
        form = StudentForm(request.POST, request.FILES, instance=student)
        if form.is_valid():
            form.save()
            log_audit(request, 'Update', 'Student', student.id, f'Updated student {student.name}')
            messages.success(request, 'Student updated successfully!')
            return redirect('admin_students')
    else:
        form = StudentForm(instance=student)
    context = {'form': form, 'title': 'Edit Student', 'student': student}
    context.update(get_role_context(request))
    return render(request, 'admin/student_form.html', context)


@login_required
@admin_required
def admin_delete_student(request, student_id):
    """Delete a student"""
    student = get_object_or_404(Student, id=student_id)
    if request.method == 'POST':
        name = student.name
        if student.user:
            student.user.delete()
        student.delete()
        log_audit(request, 'Delete', 'Student', student_id, f'Deleted student {name}')
        messages.success(request, 'Student deleted successfully!')
        return redirect('admin_students')
    return render(request, 'admin/student_confirm_delete.html', {'student': student})


# ----- Teacher Management -----

@login_required
@admin_required
def admin_teachers(request):
    """List all teachers"""
    teachers = Teacher.objects.all().select_related('subject', 'assigned_class')
    context = {'teachers': teachers}
    context.update(get_role_context(request))
    return render(request, 'admin/teachers.html', context)


@login_required
@admin_required
def admin_add_teacher(request):
    """Add a new teacher"""
    if request.method == 'POST':
        form = TeacherForm(request.POST, request.FILES)
        if form.is_valid():
            teacher = form.save()
            # Create user account
            username = f"TCH{teacher.teacher_id}"
            password = f"tch@{teacher.teacher_id[-4:]}"
            user = User.objects.create_user(
                username=username,
                email=teacher.email,
                password=password,
                first_name=teacher.name.split()[0] if teacher.name.split() else teacher.name
            )
            user.is_staff = True
            user.save()
            teacher.user = user
            teacher.save()
            log_audit(request, 'Create', 'Teacher', teacher.id, f'Created teacher {teacher.name}')
            messages.success(request, f'Teacher added! Username: {username}, Password: {password}')
            return redirect('admin_teachers')
    else:
        form = TeacherForm()
    context = {'form': form, 'title': 'Add Teacher'}
    context.update(get_role_context(request))
    return render(request, 'admin/teacher_form.html', context)


@login_required
@admin_required
def admin_edit_teacher(request, teacher_id):
    """Edit teacher details"""
    teacher = get_object_or_404(Teacher, id=teacher_id)
    if request.method == 'POST':
        form = TeacherForm(request.POST, request.FILES, instance=teacher)
        if form.is_valid():
            form.save()
            log_audit(request, 'Update', 'Teacher', teacher.id, f'Updated teacher {teacher.name}')
            messages.success(request, 'Teacher updated successfully!')
            return redirect('admin_teachers')
    else:
        form = TeacherForm(instance=teacher)
    context = {'form': form, 'title': 'Edit Teacher', 'teacher': teacher}
    context.update(get_role_context(request))
    return render(request, 'admin/teacher_form.html', context)


@login_required
@admin_required
def admin_delete_teacher(request, teacher_id):
    """Delete a teacher"""
    teacher = get_object_or_404(Teacher, id=teacher_id)
    if request.method == 'POST':
        name = teacher.name
        if teacher.user:
            teacher.user.delete()
        teacher.delete()
        log_audit(request, 'Delete', 'Teacher', teacher_id, f'Deleted teacher {name}')
        messages.success(request, 'Teacher deleted successfully!')
        return redirect('admin_teachers')
    return render(request, 'admin/teacher_confirm_delete.html', {'teacher': teacher})


# ----- Class Management -----

@login_required
@admin_required
def admin_classes(request):
    """List all classes"""
    classes = Class.objects.annotate(
        student_count=Count('students', distinct=True),
        teacher_count=Count('teachers', distinct=True),
        subject_count=Count('subjects', distinct=True)
    )
    sections = Section.objects.all().select_related('class_group')
    subjects = Subject.objects.all().select_related('class_group')
    context = {
        'classes': classes,
        'sections': sections,
        'subjects': subjects,
        'class_form': ClassForm(),
        'section_form': SectionForm(),
        'subject_form': SubjectForm(),
    }
    context.update(get_role_context(request))
    return render(request, 'admin/classes.html', context)


@login_required
@admin_required
def admin_add_class(request):
    """Add a new class"""
    if request.method == 'POST':
        form = ClassForm(request.POST)
        if form.is_valid():
            cls = form.save()
            log_audit(request, 'Create', 'Class', cls.id)
            messages.success(request, 'Class added successfully!')
    return redirect('admin_classes')


@login_required
@admin_required
def admin_delete_class(request, class_id):
    cls = get_object_or_404(Class, id=class_id)
    cls.delete()
    messages.success(request, 'Class deleted successfully!')
    return redirect('admin_classes')


@login_required
@admin_required
def admin_sections(request):
    return redirect('admin_classes')


@login_required
@admin_required
def admin_add_section(request):
    if request.method == 'POST':
        form = SectionForm(request.POST)
        if form.is_valid():
            form.save()
            messages.success(request, 'Section added successfully!')
    return redirect('admin_classes')


@login_required
@admin_required
def admin_delete_section(request, section_id):
    section = get_object_or_404(Section, id=section_id)
    section.delete()
    messages.success(request, 'Section deleted successfully!')
    return redirect('admin_classes')


@login_required
@admin_required
def admin_subjects(request):
    return redirect('admin_classes')


@login_required
@admin_required
def admin_add_subject(request):
    if request.method == 'POST':
        form = SubjectForm(request.POST)
        if form.is_valid():
            form.save()
            messages.success(request, 'Subject added successfully!')
    return redirect('admin_classes')


@login_required
@admin_required
def admin_delete_subject(request, subject_id):
    subject = get_object_or_404(Subject, id=subject_id)
    subject.delete()
    messages.success(request, 'Subject deleted successfully!')
    return redirect('admin_classes')


# ----- Attendance Reports (Admin) -----

@login_required
@admin_required
def admin_attendance(request):
    """View attendance records and generate reports"""
    date_from = request.GET.get('date_from', date.today().strftime('%Y-%m-%d'))
    date_to = request.GET.get('date_to', date.today().strftime('%Y-%m-%d'))
    class_id = request.GET.get('class')
    section_id = request.GET.get('section')
    subject_id = request.GET.get('subject')

    records = Attendance.objects.all().select_related('student', 'subject', 'class_group', 'section')

    if date_from:
        records = records.filter(date__gte=date_from)
    if date_to:
        records = records.filter(date__lte=date_to)
    if class_id:
        records = records.filter(class_group_id=class_id)
    if section_id:
        records = records.filter(section_id=section_id)
    if subject_id:
        records = records.filter(subject_id=subject_id)

    records = records.order_by('-date', 'student__name')

    # Store filters in session for PDF/Excel export
    request.session['attendance_filters'] = {
        'date_from': date_from,
        'date_to': date_to,
        'class_id': class_id,
        'section_id': section_id,
        'subject_id': subject_id,
    }

    paginator = Paginator(records, 50)
    page_number = request.GET.get('page')
    page_obj = paginator.get_page(page_number)

    context = {
        'records': page_obj,
        'classes': Class.objects.all(),
        'sections': Section.objects.all(),
        'subjects': Subject.objects.all(),
        'date_from': date_from,
        'date_to': date_to,
        'selected_class': class_id,
        'selected_section': section_id,
        'selected_subject': subject_id,
    }
    context.update(get_role_context(request))
    return render(request, 'admin/attendance.html', context)


@login_required
@admin_required
def admin_attendance_pdf(request):
    """Export attendance report as PDF"""
    filters = request.session.get('attendance_filters', {})
    records = Attendance.objects.all().select_related('student', 'subject', 'class_group', 'section')

    if filters.get('date_from'):
        records = records.filter(date__gte=filters['date_from'])
    if filters.get('date_to'):
        records = records.filter(date__lte=filters['date_to'])
    if filters.get('class_id'):
        records = records.filter(class_group_id=filters['class_id'])
    if filters.get('section_id'):
        records = records.filter(section_id=filters['section_id'])
    if filters.get('subject_id'):
        records = records.filter(subject_id=filters['subject_id'])

    class_name = Class.objects.get(id=filters['class_id']).name if filters.get('class_id') else 'All'
    section_name = Section.objects.get(id=filters['section_id']).name if filters.get('section_id') else 'All'
    subject_name = Subject.objects.get(id=filters['subject_id']).name if filters.get('subject_id') else 'All'

    pdf = generate_attendance_pdf(records, class_name, section_name, subject_name,
                                   filters.get('date_from', ''), filters.get('date_to', ''))

    response = HttpResponse(pdf, content_type='application/pdf')
    response['Content-Disposition'] = 'attachment; filename="attendance_report.pdf"'
    return response


@login_required
@admin_required
def admin_attendance_excel(request):
    """Export attendance report as Excel"""
    filters = request.session.get('attendance_filters', {})
    records = Attendance.objects.all().select_related('student', 'subject', 'class_group', 'section')

    if filters.get('date_from'):
        records = records.filter(date__gte=filters['date_from'])
    if filters.get('date_to'):
        records = records.filter(date__lte=filters['date_to'])
    if filters.get('class_id'):
        records = records.filter(class_group_id=filters['class_id'])
    if filters.get('section_id'):
        records = records.filter(section_id=filters['section_id'])
    if filters.get('subject_id'):
        records = records.filter(subject_id=filters['subject_id'])

    excel_file = export_attendance_excel(records)
    response = HttpResponse(
        excel_file.read(),
        content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )
    response['Content-Disposition'] = 'attachment; filename="attendance_report.xlsx"'
    return response


# ----- Fee Management (Admin) -----

@login_required
@admin_required
def admin_fees(request):
    """Fee management dashboard"""
    fees = Fee.objects.all().select_related('student').order_by('-created_at')

    # Search
    search = request.GET.get('search', '')
    if search:
        fees = fees.filter(
            Q(student__name__icontains=search) |
            Q(student__roll_number__icontains=search)
        )

    # Filter by status
    status = request.GET.get('status', '')
    if status:
        fees = fees.filter(payment_status=status)

    paginator = Paginator(fees, 20)
    page_number = request.GET.get('page')
    page_obj = paginator.get_page(page_number)

    # Summary
    summary = fees.aggregate(
        total=Sum('total_fee'),
        paid=Sum('paid_fee'),
        due=Sum('due_fee')
    )

    context = {
        'fees': page_obj,
        'summary': summary,
        'search': search,
        'status_filter': status,
        'status_choices': Fee.PAYMENT_STATUS,
    }
    context.update(get_role_context(request))
    return render(request, 'admin/fees.html', context)


@login_required
@admin_required
def admin_add_fee(request):
    """Add fee structure for a student"""
    if request.method == 'POST':
        form = FeeForm(request.POST)
        if form.is_valid():
            fee = form.save()
            log_audit(request, 'Create', 'Fee', fee.id, f'Added fee for {fee.student.name}')
            messages.success(request, 'Fee record added successfully!')
            return redirect('admin_fees')
    else:
        form = FeeForm()
    context = {'form': form, 'title': 'Add Fee Record'}
    context.update(get_role_context(request))
    return render(request, 'admin/fee_form.html', context)


@login_required
@admin_required
def admin_pay_fee(request, fee_id):
    """Record fee payment"""
    fee = get_object_or_404(Fee, id=fee_id)
    if request.method == 'POST':
        form = FeePaymentForm(request.POST)
        if form.is_valid():
            payment = form.save(commit=False)
            payment.fee = fee
            payment.receipt_number = generate_receipt_number()
            payment.save()

            # Update fee record
            fee.paid_fee += payment.amount
            fee.save()

            log_audit(request, 'Payment', 'Fee', fee.id, f'Payment of ${payment.amount} received from {fee.student.name}')
            messages.success(request, f'Payment of ${payment.amount} recorded successfully! Receipt: {payment.receipt_number}')
            return redirect('admin_fees')
    else:
        form = FeePaymentForm()
    context = {
        'form': form,
        'fee': fee,
        'student': fee.student,
        'pending': fee.due_fee,
    }
    context.update(get_role_context(request))
    return render(request, 'admin/fee_payment.html', context)


@login_required
@admin_required
def admin_fee_receipt(request, payment_id):
    """Download fee receipt PDF"""
    payment = get_object_or_404(FeePayment, id=payment_id)
    pdf = generate_fee_receipt(payment)
    response = HttpResponse(pdf, content_type='application/pdf')
    response['Content-Disposition'] = f'attachment; filename="receipt_{payment.receipt_number}.pdf"'
    return response


@login_required
@admin_required
def admin_fee_pdf(request):
    """Export fee report as PDF"""
    fees = Fee.objects.all().select_related('student')
    pdf = generate_fee_report_pdf(fees)
    response = HttpResponse(pdf, content_type='application/pdf')
    response['Content-Disposition'] = 'attachment; filename="fee_report.pdf"'
    return response


@login_required
@admin_required
def admin_fee_excel(request):
    """Export fee report as Excel"""
    fees = Fee.objects.all().select_related('student')
    excel_file = export_fee_excel(fees)
    response = HttpResponse(
        excel_file.read(),
        content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )
    response['Content-Disposition'] = 'attachment; filename="fee_report.xlsx"'
    return response


# ==================== TEACHER VIEWS ====================

@login_required
@teacher_required
def teacher_dashboard(request):
    """Teacher dashboard"""
    teacher = request.teacher
    today = date.today()

    # Today's attendance summary
    today_attendance = Attendance.objects.filter(
        class_group=teacher.assigned_class,
        date=today
    ) if teacher.assigned_class else Attendance.objects.none()

    total_today = today_attendance.count()
    present_today = today_attendance.filter(status='present').count()

    # Pending assignments
    pending_assignments = Assignment.objects.filter(
        teacher=teacher,
        due_date__gte=today
    ).count()

    # Total assignments
    total_assignments = Assignment.objects.filter(teacher=teacher).count()

    # Recent submissions for evaluation
    recent_submissions = Submission.objects.filter(
        assignment__teacher=teacher,
        is_evaluated=False
    ).select_related('student', 'assignment')[:5]

    context = {
        'total_today': total_today,
        'present_today': present_today,
        'pending_assignments': pending_assignments,
        'total_assignments': total_assignments,
        'recent_submissions': recent_submissions,
        'today': today,
    }
    context.update(get_role_context(request))
    return render(request, 'teacher/dashboard.html', context)


# ----- Attendance Marking -----

@login_required
@teacher_required
def teacher_attendance(request):
    """Attendance marking page"""
    teacher = request.teacher
    context = {
        'classes': Class.objects.all(),
        'sections': Section.objects.all(),
        'subjects': Subject.objects.all(),
        'teacher': teacher,
    }
    context.update(get_role_context(request))
    return render(request, 'teacher/attendance.html', context)


@login_required
@teacher_required
def teacher_mark_attendance(request):
    """Process attendance marking"""
    if request.method == 'POST':
        teacher = request.teacher
        class_id = request.POST.get('class_group')
        section_id = request.POST.get('section')
        subject_id = request.POST.get('subject')
        attendance_date = request.POST.get('date')

        students = Student.objects.filter(
            class_group_id=class_id,
            section_id=section_id
        )

        if not students:
            messages.warning(request, 'No students found for the selected class and section.')
            return redirect('teacher_attendance')

        marked_count = 0
        for student in students:
            status = request.POST.get(f'status_{student.id}')
            if status:
                Attendance.objects.update_or_create(
                    student=student,
                    subject_id=subject_id,
                    date=attendance_date,
                    defaults={
                        'status': status,
                        'class_group_id': class_id,
                        'section_id': section_id,
                        'marked_by': teacher,
                    }
                )
                marked_count += 1

        log_audit(
            request, 'Mark Attendance', 'Attendance', None,
            f'Marked attendance for {marked_count} students on {attendance_date}'
        )
        messages.success(request, f'Attendance marked for {marked_count} students!')
        return redirect('teacher_attendance')

    return redirect('teacher_attendance')


@login_required
@teacher_required
def teacher_view_attendance(request):
    """View attendance records"""
    teacher = request.teacher
    date = request.GET.get('date', date.today().strftime('%Y-%m-%d'))
    section_id = request.GET.get('section')
    subject_id = request.GET.get('subject')

    records = Attendance.objects.filter(
        class_group=teacher.assigned_class,
        date=date
    ) if teacher.assigned_class else Attendance.objects.none()

    if section_id:
        records = records.filter(section_id=section_id)
    if subject_id:
        records = records.filter(subject_id=subject_id)

    context = {
        'records': records.select_related('student', 'subject', 'section'),
        'sections': Section.objects.filter(class_group=teacher.assigned_class) if teacher.assigned_class else [],
        'subjects': Subject.objects.filter(class_group=teacher.assigned_class) if teacher.assigned_class else [],
        'selected_date': date,
        'selected_section': section_id,
        'selected_subject': subject_id,
    }
    context.update(get_role_context(request))
    return render(request, 'teacher/view_attendance.html', context)


# ----- Assignment Management -----

@login_required
@teacher_required
def teacher_assignments(request):
    """List teacher's assignments"""
    teacher = request.teacher
    assignments = Assignment.objects.filter(teacher=teacher).prefetch_related('assigned_classes', 'assigned_sections')
    context = {'assignments': assignments}
    context.update(get_role_context(request))
    return render(request, 'teacher/assignments.html', context)


@login_required
@teacher_required
def teacher_add_assignment(request):
    """Create a new assignment"""
    if request.method == 'POST':
        form = AssignmentForm(request.POST, request.FILES)
        if form.is_valid():
            assignment = form.save(commit=False)
            assignment.teacher = request.teacher
            assignment.save()
            form.save_m2m()
            log_audit(request, 'Create', 'Assignment', assignment.id, f'Created assignment {assignment.title}')
            messages.success(request, 'Assignment created successfully!')
            return redirect('teacher_assignments')
    else:
        form = AssignmentForm()
    context = {'form': form, 'title': 'Create Assignment'}
    context.update(get_role_context(request))
    return render(request, 'teacher/assignment_form.html', context)


@login_required
@teacher_required
def teacher_edit_assignment(request, assignment_id):
    """Edit an assignment"""
    assignment = get_object_or_404(Assignment, id=assignment_id, teacher=request.teacher)
    if request.method == 'POST':
        form = AssignmentForm(request.POST, request.FILES, instance=assignment)
        if form.is_valid():
            form.save()
            messages.success(request, 'Assignment updated successfully!')
            return redirect('teacher_assignments')
    else:
        form = AssignmentForm(instance=assignment)
    context = {'form': form, 'title': 'Edit Assignment', 'assignment': assignment}
    context.update(get_role_context(request))
    return render(request, 'teacher/assignment_form.html', context)


@login_required
@teacher_required
def teacher_delete_assignment(request, assignment_id):
    """Delete an assignment"""
    assignment = get_object_or_404(Assignment, id=assignment_id, teacher=request.teacher)
    if request.method == 'POST':
        assignment.delete()
        messages.success(request, 'Assignment deleted successfully!')
        return redirect('teacher_assignments')
    return render(request, 'teacher/assignment_confirm_delete.html', {'assignment': assignment})


# ----- Assignment Evaluation -----

@login_required
@teacher_required
def teacher_evaluate_assignment(request, assignment_id):
    """View all submissions for an assignment"""
    assignment = get_object_or_404(Assignment, id=assignment_id, teacher=request.teacher)
    submissions = Submission.objects.filter(assignment=assignment).select_related('student')

    evaluated = submissions.filter(is_evaluated=True).count()
    pending = submissions.filter(is_evaluated=False).count()

    context = {
        'assignment': assignment,
        'submissions': submissions,
        'evaluated': evaluated,
        'pending': pending,
        'total': submissions.count(),
    }
    context.update(get_role_context(request))
    return render(request, 'teacher/evaluate.html', context)


@login_required
@teacher_required
def teacher_evaluate_submission(request, submission_id):
    """Evaluate a single submission"""
    submission = get_object_or_404(Submission, id=submission_id, assignment__teacher=request.teacher)
    if request.method == 'POST':
        form = SubmissionEvaluationForm(request.POST, instance=submission)
        if form.is_valid():
            sub = form.save(commit=False)
            sub.is_evaluated = True
            sub.save()
            messages.success(request, 'Submission evaluated successfully!')
            return redirect('teacher_evaluate_assignment', assignment_id=submission.assignment.id)
    else:
        form = SubmissionEvaluationForm(instance=submission)
    context = {
        'form': form,
        'submission': submission,
        'assignment': submission.assignment,
    }
    context.update(get_role_context(request))
    return render(request, 'teacher/evaluate_submission.html', context)


# ==================== STUDENT VIEWS ====================

@login_required
@student_required
def student_dashboard(request):
    """Student dashboard"""
    student = request.student

    # Attendance stats
    attendance_stats = get_attendance_stats(student)
    subject_wise = get_subject_wise_attendance(student)

    # Monthly attendance for chart
    monthly = get_monthly_attendance(student)

    # Pending assignments
    pending_assignments = Assignment.objects.filter(
        assigned_classes=student.class_group,
        assigned_sections=student.section,
        due_date__gte=date.today()
    ).exclude(
        submissions__student=student
    ).count()

    # Fee info
    try:
        fee = Fee.objects.filter(student=student).latest('created_at')
    except Fee.DoesNotExist:
        fee = None

    context = {
        'attendance_stats': attendance_stats,
        'subject_wise': subject_wise,
        'monthly_dates': json.dumps(monthly['dates']),
        'monthly_statuses': json.dumps(monthly['statuses']),
        'monthly_label': monthly['month'],
        'pending_assignments': pending_assignments,
        'fee': fee,
    }
    context.update(get_role_context(request))
    return render(request, 'student/dashboard.html', context)


@login_required
@student_required
def student_attendance(request):
    """Student attendance view"""
    student = request.student
    subject_id = request.GET.get('subject')

    # Subject-wise attendance
    subject_wise = get_subject_wise_attendance(student)

    # Monthly attendance
    monthly = get_monthly_attendance(student)

    # Detailed records
    records = Attendance.objects.filter(student=student)
    if subject_id:
        records = records.filter(subject_id=subject_id)
    records = records.select_related('subject').order_by('-date')[:60]

    context = {
        'subject_wise': subject_wise,
        'records': records,
        'monthly_dates': json.dumps(monthly['dates']),
        'monthly_statuses': json.dumps(monthly['statuses']),
        'monthly_label': monthly['month'],
        'subjects': Subject.objects.filter(class_group=student.class_group),
        'selected_subject': subject_id,
    }
    context.update(get_role_context(request))
    return render(request, 'student/attendance.html', context)


@login_required
@student_required
def student_assignments(request):
    """View assignments and submissions"""
    student = request.student
    assignments = Assignment.objects.filter(
        assigned_classes=student.class_group,
        assigned_sections=student.section
    ).prefetch_related('submissions').order_by('-created_at')

    context = {'assignments': assignments}
    context.update(get_role_context(request))
    return render(request, 'student/assignments.html', context)


@login_required
@student_required
def student_submit_assignment(request, assignment_id):
    """Submit an assignment"""
    assignment = get_object_or_404(Assignment, id=assignment_id,
                                    assigned_classes=request.student.class_group,
                                    assigned_sections=request.student.section)

    # Check if already submitted
    existing = Submission.objects.filter(assignment=assignment, student=request.student).first()
    if existing and existing.is_evaluated:
        messages.warning(request, 'This assignment has already been evaluated.')
        return redirect('student_assignments')

    if request.method == 'POST' and request.FILES.get('file'):
        file = request.FILES['file']
        # Validate file type
        allowed_types = ['.pdf', '.docx', '.doc', '.jpg', '.jpeg', '.png']
        ext = os.path.splitext(file.name)[1].lower()
        if ext not in allowed_types:
            messages.error(request, 'Invalid file type. Allowed: PDF, DOCX, Images')
            return redirect('student_assignments')

        Submission.objects.update_or_create(
            assignment=assignment,
            student=request.student,
            defaults={
                'uploaded_file': file,
                'submission_date': timezone.now(),
                'is_evaluated': False,
            }
        )
        log_audit(request, 'Submit', 'Submission', assignment.id, f'{request.student.name} submitted {assignment.title}')
        messages.success(request, 'Assignment submitted successfully!')
        return redirect('student_assignments')

    return render(request, 'student/submit_assignment.html', {'assignment': assignment})


@login_required
@student_required
def student_fees(request):
    """View fee details and receipts"""
    student = request.student
    fees = Fee.objects.filter(student=student).prefetch_related('payments').order_by('-created_at')

    context = {'fees': fees}
    context.update(get_role_context(request))
    return render(request, 'student/fees.html', context)


@login_required
@student_required
def student_fee_receipt(request, payment_id):
    """Download fee receipt"""
    payment = get_object_or_404(FeePayment, id=payment_id, fee__student=request.student)
    pdf = generate_fee_receipt(payment)
    response = HttpResponse(pdf, content_type='application/pdf')
    response['Content-Disposition'] = f'attachment; filename="receipt_{payment.receipt_number}.pdf"'
    return response


@login_required
@student_required
def student_profile(request):
    """Student profile page"""
    student = request.student
    context = {'student': student}
    context.update(get_role_context(request))
    return render(request, 'student/profile.html', context)


@login_required
@student_required
def student_update_photo(request):
    """Update profile photo"""
    if request.method == 'POST' and request.FILES.get('profile_photo'):
        student = request.student
        student.profile_photo = request.FILES['profile_photo']
        student.save()
        messages.success(request, 'Profile photo updated successfully!')
    return redirect('student_profile')


# ==================== AJAX Endpoints ====================

def get_sections(request):
    """Return sections for a given class (AJAX)"""
    class_id = request.GET.get('class_id')
    sections = Section.objects.filter(class_group_id=class_id).values('id', 'name')
    return JsonResponse(list(sections), safe=False)


def get_students(request):
    """Return students for a given class and section (AJAX)"""
    class_id = request.GET.get('class_id')
    section_id = request.GET.get('section_id')
    students = Student.objects.filter(
        class_group_id=class_id,
        section_id=section_id
    ).values('id', 'name', 'roll_number')
    return JsonResponse(list(students), safe=False)

