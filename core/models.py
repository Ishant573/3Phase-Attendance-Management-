from django.db import models
from django.contrib.auth.models import User
from django.core.validators import MinValueValidator, MaxValueValidator
import random
import string

# ==================== Helper Functions ====================

def generate_roll_number():
    """Generate a unique 12-digit roll number"""
    return ''.join(random.choices(string.digits, k=12))

def student_photo_path(instance, filename):
    return f'students/{instance.roll_number}/{filename}'

def assignment_file_path(instance, filename):
    return f'assignments/{instance.id}/{filename}'

def submission_file_path(instance, filename):
    return f'submissions/{instance.assignment.id}/{instance.student.roll_number}/{filename}'

# ==================== Class & Section Models ====================

class Class(models.Model):
    name = models.CharField(max_length=50, unique=True)  # e.g., Class 10, Class 12
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name

    class Meta:
        verbose_name_plural = "Classes"
        ordering = ['name']


class Section(models.Model):
    name = models.CharField(max_length=20)  # e.g., A, B, C
    class_group = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='sections')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.class_group.name} - Section {self.name}"

    class Meta:
        unique_together = ['name', 'class_group']
        ordering = ['class_group', 'name']


class Subject(models.Model):
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=20, unique=True)
    class_group = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='subjects')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.code})"

    class Meta:
        ordering = ['class_group', 'name']


# ==================== Student Model ====================

class Student(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, null=True, blank=True)
    roll_number = models.CharField(max_length=12, unique=True, default=generate_roll_number, editable=False)
    name = models.CharField(max_length=200)
    father_name = models.CharField(max_length=200)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=15)
    class_group = models.ForeignKey(Class, on_delete=models.SET_NULL, null=True, related_name='students')
    section = models.ForeignKey(Section, on_delete=models.SET_NULL, null=True, related_name='students')
    address = models.TextField(blank=True)
    admission_date = models.DateField(auto_now_add=True)
    profile_photo = models.ImageField(upload_to=student_photo_path, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.name} ({self.roll_number})"

    class Meta:
        ordering = ['name']


# ==================== Helper for Teacher ID ====================

def generate_teacher_id():
    """Generate a unique 4-digit teacher ID"""
    last_teacher = Teacher.objects.order_by('-id').first()
    if last_teacher and last_teacher.teacher_id and last_teacher.teacher_id.isdigit():
        next_id = int(last_teacher.teacher_id) + 1
    else:
        next_id = 1
    return str(next_id).zfill(4)


# ==================== Teacher Model ====================

class Teacher(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, null=True, blank=True)
    teacher_id = models.CharField(max_length=20, unique=True, editable=False)
    name = models.CharField(max_length=200)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=15)
    subject = models.ForeignKey(Subject, on_delete=models.SET_NULL, null=True, related_name='teachers')
    assigned_class = models.ForeignKey(Class, on_delete=models.SET_NULL, null=True, related_name='teachers')
    assigned_sections = models.ManyToManyField(Section, blank=True, related_name='teachers')
    profile_photo = models.ImageField(upload_to='teachers/', blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.teacher_id:
            self.teacher_id = generate_teacher_id()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.teacher_id})"

    class Meta:
        ordering = ['name']


# ==================== Attendance Model ====================

class Attendance(models.Model):
    STATUS_CHOICES = [
        ('present', 'Present'),
        ('absent', 'Absent'),
        ('leave', 'Leave'),
    ]

    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='attendance_records')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='attendance_records')
    class_group = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='attendance_records')
    section = models.ForeignKey(Section, on_delete=models.CASCADE, related_name='attendance_records')
    date = models.DateField()
    status = models.CharField(max_length=10, choices=STATUS_CHOICES)
    marked_by = models.ForeignKey(Teacher, on_delete=models.SET_NULL, null=True, related_name='marked_attendance')
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.student.name} - {self.date} - {self.status}"

    class Meta:
        unique_together = ['student', 'subject', 'date']
        ordering = ['-date']


# ==================== Assignment Models ====================

class Assignment(models.Model):
    teacher = models.ForeignKey(Teacher, on_delete=models.CASCADE, related_name='assignments')
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='assignments')
    assigned_classes = models.ManyToManyField(Class, related_name='assignments')
    assigned_sections = models.ManyToManyField(Section, related_name='assignments')
    due_date = models.DateField()
    max_marks = models.PositiveIntegerField(default=100)
    file = models.FileField(upload_to=assignment_file_path, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title

    class Meta:
        ordering = ['-created_at']


class Submission(models.Model):
    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name='submissions')
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='submissions')
    uploaded_file = models.FileField(upload_to=submission_file_path)
    submission_date = models.DateTimeField(auto_now_add=True)
    marks = models.PositiveIntegerField(null=True, blank=True)
    remarks = models.TextField(blank=True)
    feedback = models.TextField(blank=True)
    is_evaluated = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.student.name} - {self.assignment.title}"

    class Meta:
        unique_together = ['assignment', 'student']
        ordering = ['-submission_date']


# ==================== Fee Model ====================

class Fee(models.Model):
    PAYMENT_STATUS = [
        ('paid', 'Paid'),
        ('partial', 'Partial'),
        ('pending', 'Pending'),
        ('overdue', 'Overdue'),
    ]

    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='fees')
    total_fee = models.DecimalField(max_digits=10, decimal_places=2)
    paid_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    due_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    payment_status = models.CharField(max_length=10, choices=PAYMENT_STATUS, default='pending')
    payment_date = models.DateField(null=True, blank=True)
    due_date = models.DateField(null=True, blank=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.student.name} - Fee {self.id}"

    def save(self, *args, **kwargs):
        self.due_fee = self.total_fee - self.paid_fee
        if self.paid_fee >= self.total_fee:
            self.payment_status = 'paid'
        elif self.paid_fee > 0:
            self.payment_status = 'partial'
        else:
            self.payment_status = 'pending'
        super().save(*args, **kwargs)

    class Meta:
        ordering = ['-created_at']


# ==================== Fee Payment Record ====================

class FeePayment(models.Model):
    fee = models.ForeignKey(Fee, on_delete=models.CASCADE, related_name='payments')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_date = models.DateTimeField(auto_now_add=True)
    payment_method = models.CharField(max_length=50, default='cash')
    receipt_number = models.CharField(max_length=50, unique=True)
    remarks = models.TextField(blank=True)

    def __str__(self):
        return f"Receipt {self.receipt_number} - {self.amount}"


# ==================== Audit Log ====================

class AuditLog(models.Model):
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    action = models.CharField(max_length=200)
    model_name = models.CharField(max_length=50)
    object_id = models.PositiveIntegerField(null=True, blank=True)
    details = models.TextField(blank=True)
    ip_address = models.GenericIPAddressField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user} - {self.action} - {self.created_at}"

    class Meta:
        ordering = ['-created_at']

