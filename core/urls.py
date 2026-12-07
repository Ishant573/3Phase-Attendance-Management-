from django.urls import path
from . import views

urlpatterns = [
    # Authentication
    path('', views.home, name='home'),
    path('login/', views.login_view, name='login'),
    path('logout/', views.logout_view, name='logout'),
    path('forgot-password/', views.forgot_password, name='forgot_password'),
    path('change-password/', views.change_password, name='change_password'),

    # Dashboard Routing
    path('dashboard/', views.dashboard_redirect, name='dashboard'),

    # Admin URLs
    path('admin/dashboard/', views.admin_dashboard, name='admin_dashboard'),

    # Student Management
    path('admin/students/', views.admin_students, name='admin_students'),
    path('admin/students/add/', views.admin_add_student, name='admin_add_student'),
    path('admin/students/edit/<int:student_id>/', views.admin_edit_student, name='admin_edit_student'),
    path('admin/students/delete/<int:student_id>/', views.admin_delete_student, name='admin_delete_student'),

    # Teacher Management
    path('admin/teachers/', views.admin_teachers, name='admin_teachers'),
    path('admin/teachers/add/', views.admin_add_teacher, name='admin_add_teacher'),
    path('admin/teachers/edit/<int:teacher_id>/', views.admin_edit_teacher, name='admin_edit_teacher'),
    path('admin/teachers/delete/<int:teacher_id>/', views.admin_delete_teacher, name='admin_delete_teacher'),

    # Class Management
    path('admin/classes/', views.admin_classes, name='admin_classes'),
    path('admin/classes/add/', views.admin_add_class, name='admin_add_class'),
    path('admin/classes/delete/<int:class_id>/', views.admin_delete_class, name='admin_delete_class'),

    # Section Management
    path('admin/sections/', views.admin_sections, name='admin_sections'),
    path('admin/sections/add/', views.admin_add_section, name='admin_add_section'),
    path('admin/sections/delete/<int:section_id>/', views.admin_delete_section, name='admin_delete_section'),

    # Subject Management
    path('admin/subjects/', views.admin_subjects, name='admin_subjects'),
    path('admin/subjects/add/', views.admin_add_subject, name='admin_add_subject'),
    path('admin/subjects/delete/<int:subject_id>/', views.admin_delete_subject, name='admin_delete_subject'),

    # Attendance Reports (Admin)
    path('admin/attendance/', views.admin_attendance, name='admin_attendance'),
    path('admin/attendance/pdf/', views.admin_attendance_pdf, name='admin_attendance_pdf'),
    path('admin/attendance/excel/', views.admin_attendance_excel, name='admin_attendance_excel'),

    # Fee Management (Admin)
    path('admin/fees/', views.admin_fees, name='admin_fees'),
    path('admin/fees/add/', views.admin_add_fee, name='admin_add_fee'),
    path('admin/fees/pay/<int:fee_id>/', views.admin_pay_fee, name='admin_pay_fee'),
    path('admin/fees/receipt/<int:payment_id>/', views.admin_fee_receipt, name='admin_fee_receipt'),
    path('admin/fees/report/pdf/', views.admin_fee_pdf, name='admin_fee_pdf'),
    path('admin/fees/report/excel/', views.admin_fee_excel, name='admin_fee_excel'),

    # Teacher URLs
    path('teacher/dashboard/', views.teacher_dashboard, name='teacher_dashboard'),

    # Attendance Marking
    path('teacher/attendance/', views.teacher_attendance, name='teacher_attendance'),
    path('teacher/attendance/mark/', views.teacher_mark_attendance, name='teacher_mark_attendance'),
    path('teacher/attendance/view/', views.teacher_view_attendance, name='teacher_view_attendance'),

    # Assignment Management
    path('teacher/assignments/', views.teacher_assignments, name='teacher_assignments'),
    path('teacher/assignments/add/', views.teacher_add_assignment, name='teacher_add_assignment'),
    path('teacher/assignments/edit/<int:assignment_id>/', views.teacher_edit_assignment, name='teacher_edit_assignment'),
    path('teacher/assignments/delete/<int:assignment_id>/', views.teacher_delete_assignment, name='teacher_delete_assignment'),

    # Assignment Evaluation
    path('teacher/assignments/evaluate/<int:assignment_id>/', views.teacher_evaluate_assignment, name='teacher_evaluate_assignment'),
    path('teacher/assignments/evaluate-submission/<int:submission_id>/', views.teacher_evaluate_submission, name='teacher_evaluate_submission'),

    # Student URLs
    path('student/dashboard/', views.student_dashboard, name='student_dashboard'),
    path('student/attendance/', views.student_attendance, name='student_attendance'),
    path('student/assignments/', views.student_assignments, name='student_assignments'),
    path('student/assignments/submit/<int:assignment_id>/', views.student_submit_assignment, name='student_submit_assignment'),
    path('student/fees/', views.student_fees, name='student_fees'),
    path('student/fees/receipt/<int:payment_id>/', views.student_fee_receipt, name='student_fee_receipt'),
    path('student/profile/', views.student_profile, name='student_profile'),
    path('student/profile/update-photo/', views.student_update_photo, name='student_update_photo'),

    # AJAX endpoints
    path('ajax/get-sections/', views.get_sections, name='get_sections'),
    path('ajax/get-students/', views.get_students, name='get_students'),
]

