from django.shortcuts import redirect
from django.contrib import messages
from functools import wraps
from .models import Student, Teacher

def admin_required(view_func):
    """Decorator to check if user is admin"""
    @wraps(view_func)
    def _wrapped_view(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return redirect('login')
        if not request.user.is_superuser:
            messages.error(request, 'Access denied. Admin privileges required.')
            return redirect('dashboard')
        return view_func(request, *args, **kwargs)
    return _wrapped_view


def teacher_required(view_func):
    """Decorator to check if user is a teacher (admins can also access)"""
    @wraps(view_func)
    def _wrapped_view(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return redirect('login')
        # Allow admins to preview teacher portal
        if request.user.is_superuser:
            # Create a temporary teacher context for admin preview
            teacher = Teacher.objects.first()
            if not teacher:
                messages.error(request, 'No teacher exists. Create a teacher first via Admin > Teachers to preview this portal.')
                return redirect('admin_dashboard')
            request.teacher = teacher
            return view_func(request, *args, **kwargs)
        try:
            teacher = Teacher.objects.get(user=request.user)
        except Teacher.DoesNotExist:
            teacher = Teacher.objects.filter(email=request.user.email).first()
            if teacher:
                teacher.user = request.user
                teacher.save()
        if not teacher:
            messages.error(request, 'Access denied. Teacher account required.')
            return redirect('dashboard')
        request.teacher = teacher
        return view_func(request, *args, **kwargs)
    return _wrapped_view


def student_required(view_func):
    """Decorator to check if user is a student (admins can also access)"""
    @wraps(view_func)
    def _wrapped_view(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return redirect('login')
        # Allow admins to preview student portal
        if request.user.is_superuser:
            student = Student.objects.first()
            if not student:
                messages.error(request, 'No student exists. Create a student first via Admin > Students to preview this portal.')
                return redirect('admin_dashboard')
            request.student = student
            return view_func(request, *args, **kwargs)
        try:
            student = Student.objects.get(user=request.user)
            request.student = student
        except Student.DoesNotExist:
            messages.error(request, 'Access denied. Student account required.')
            return redirect('dashboard')
        return view_func(request, *args, **kwargs)
    return _wrapped_view


def role_redirect(view_func):
    """Redirect users to their respective dashboards"""
    @wraps(view_func)
    def _wrapped_view(request, *args, **kwargs):
        if request.user.is_authenticated:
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
        return view_func(request, *args, **kwargs)
    return _wrapped_view

