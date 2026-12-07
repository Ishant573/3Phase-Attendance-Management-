from django.contrib.auth.models import AnonymousUser, User
from django.template.loader import render_to_string
from django.test import RequestFactory, TestCase


class AdminSidebarTests(TestCase):
    def setUp(self):
        self.request_factory = RequestFactory()
        self.admin = User.objects.create_superuser(
            username='admin',
            email='admin@example.com',
            password='password',
        )

    def render_portal(self, path, user):
        request = self.request_factory.get(path)
        request.user = user
        return render_to_string(
            'base.html',
            {'request': request, 'user': user},
            request=request,
        )

    def test_admin_navigation_is_visible_in_admin_portal(self):
        rendered = self.render_portal('/admin/dashboard/', self.admin)

        self.assertIn('Admin Panel', rendered)
        self.assertIn('with-sidebar', rendered)
        self.assertIn('> Management', rendered)
        self.assertIn('Admin Portal', rendered)

    def test_admin_navigation_is_hidden_in_teacher_and_student_portals(self):
        for path in ('/teacher/dashboard/', '/student/dashboard/'):
            with self.subTest(path=path):
                rendered = self.render_portal(path, self.admin)

                self.assertNotIn('Admin Panel', rendered)
                self.assertNotIn('with-sidebar', rendered)
                self.assertNotIn('> Management', rendered)
                self.assertIn('Switch Portal', rendered)

    def test_sidebar_is_hidden_for_non_admin_users(self):
        rendered = self.render_portal('/admin/dashboard/', AnonymousUser())

        self.assertNotIn('Admin Panel', rendered)
        self.assertNotIn('with-sidebar', rendered)
