from django.contrib import admin
from .models import (
    Class, Section, Subject, Student, Teacher,
    Attendance, Assignment, Submission, Fee, FeePayment, AuditLog
)

@admin.register(Class)
class ClassAdmin(admin.ModelAdmin):
    list_display = ['name', 'created_at']

@admin.register(Section)
class SectionAdmin(admin.ModelAdmin):
    list_display = ['name', 'class_group']

@admin.register(Subject)
class SubjectAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'class_group']

@admin.register(Student)
class StudentAdmin(admin.ModelAdmin):
    list_display = ['name', 'roll_number', 'email', 'class_group', 'section']
    search_fields = ['name', 'roll_number', 'email']
    list_filter = ['class_group', 'section']

@admin.register(Teacher)
class TeacherAdmin(admin.ModelAdmin):
    list_display = ['name', 'teacher_id', 'email', 'subject', 'assigned_class']
    search_fields = ['name', 'teacher_id', 'email']

@admin.register(Attendance)
class AttendanceAdmin(admin.ModelAdmin):
    list_display = ['student', 'date', 'status', 'subject', 'class_group']
    list_filter = ['status', 'date', 'class_group']
    search_fields = ['student__name', 'student__roll_number']

@admin.register(Assignment)
class AssignmentAdmin(admin.ModelAdmin):
    list_display = ['title', 'subject', 'teacher', 'due_date', 'max_marks']
    list_filter = ['subject', 'due_date']

@admin.register(Submission)
class SubmissionAdmin(admin.ModelAdmin):
    list_display = ['student', 'assignment', 'submission_date', 'marks', 'is_evaluated']
    list_filter = ['is_evaluated', 'submission_date']

@admin.register(Fee)
class FeeAdmin(admin.ModelAdmin):
    list_display = ['student', 'total_fee', 'paid_fee', 'due_fee', 'payment_status', 'due_date']
    list_filter = ['payment_status', 'due_date']
    search_fields = ['student__name', 'student__roll_number']

@admin.register(FeePayment)
class FeePaymentAdmin(admin.ModelAdmin):
    list_display = ['fee', 'amount', 'payment_date', 'receipt_number']

@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ['user', 'action', 'model_name', 'created_at']
    list_filter = ['action', 'created_at']

