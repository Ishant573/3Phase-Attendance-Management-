/* ============================================
   Attendance Management System - Main JavaScript
   ============================================ */

$(document).ready(function() {
    // ===== CSRF Token Setup for AJAX =====
    function getCSRFToken() {
        const cookies = document.cookie.split(';');
        for (let cookie of cookies) {
            cookie = cookie.trim();
            if (cookie.startsWith('csrftoken=')) {
                return cookie.substring('csrftoken='.length, cookie.length);
            }
        }
        return '';
    }

    // Add CSRF token to all AJAX POST requests
    $.ajaxSetup({
        beforeSend: function(xhr, settings) {
            if (!(/^http:.*/.test(settings.url) || /^https:.*/.test(settings.url))) {
                // Only send CSRF token to same-origin URLs
                xhr.setRequestHeader('X-CSRFToken', getCSRFToken());
            }
        }
    });

    // Initialize Select2 on select elements
    $('.form-select').not('.no-select2').select2({
        theme: 'bootstrap-5',
        width: '100%'
    });

    // Auto-dismiss alerts after 5 seconds
    setTimeout(function() {
        $('.alert').alert('close');
    }, 5000);

    // ===== Dark Mode Toggle =====
    const darkModeToggle = document.getElementById('darkModeToggle');
    const currentTheme = localStorage.getItem('theme') || 'light';

    // Apply saved theme
    if (currentTheme === 'dark') {
        document.documentElement.setAttribute('data-bs-theme', 'dark');
        if (darkModeToggle) {
            darkModeToggle.innerHTML = '<i class="bi bi-sun-fill"></i>';
        }
    }

    if (darkModeToggle) {
        darkModeToggle.addEventListener('click', function() {
            const html = document.documentElement;
            const currentTheme = html.getAttribute('data-bs-theme');

            if (currentTheme === 'dark') {
                html.setAttribute('data-bs-theme', 'light');
                localStorage.setItem('theme', 'light');
                this.innerHTML = '<i class="bi bi-moon-stars-fill"></i>';
            } else {
                html.setAttribute('data-bs-theme', 'dark');
                localStorage.setItem('theme', 'dark');
                this.innerHTML = '<i class="bi bi-sun-fill"></i>';
            }
        });
    }

    // ===== Sidebar Toggle =====
    $('#sidebarToggle').on('click', function() {
        $('.sidebar').toggleClass('show');
    });

    // ===== Dynamic Sections on Class Change =====
    $('select[name="class_group"]').on('change', function() {
        const classId = $(this).val();
        const sectionSelect = $('select[name="section"]');

        if (classId) {
            $.getJSON('/ajax/get-sections/', { class_id: classId }, function(data) {
                sectionSelect.empty().append('<option value="">Select Section</option>');
                data.forEach(function(section) {
                    sectionSelect.append('<option value="' + section.id + '">' + section.name + '</option>');
                });
                sectionSelect.trigger('change');
            });
        } else {
            sectionSelect.empty().append('<option value="">Select Section</option>');
        }
    });

    // ===== Load Students for Attendance =====
    $('#loadStudentsBtn').on('click', function() {
        const classId = $('select[name="class_group"]').val();
        const sectionId = $('select[name="section"]').val();
        const date = $('input[name="date"]').val();

        if (!classId || !sectionId || !date) {
            alert('Please select Class, Section, and Date first.');
            return;
        }

        $.getJSON('/ajax/get-students/', {
            class_id: classId,
            section_id: sectionId
        }, function(students) {
            const container = $('#attendanceContainer');
            container.empty();

            if (students.length === 0) {
                container.html('<div class="alert alert-warning">No students found for this class and section.</div>');
                return;
            }

            students.forEach(function(student) {
                const card = `
                    <div class="attendance-card fade-in">
                        <div class="d-flex justify-content-between align-items-center mb-3">
                            <div>
                                <h6 class="mb-0">${student.name}</h6>
                                <small class="text-muted">Roll: ${student.roll_number}</small>
                            </div>
                        </div>
                        <div class="btn-group" role="group">
                            <input type="radio" class="btn-check" name="status_${student.id}" id="present_${student.id}" value="present" autocomplete="off">
                            <label class="btn btn-outline-success" for="present_${student.id}">
                                <i class="bi bi-check-circle"></i> Present
                            </label>

                            <input type="radio" class="btn-check" name="status_${student.id}" id="absent_${student.id}" value="absent" autocomplete="off">
                            <label class="btn btn-outline-danger" for="absent_${student.id}">
                                <i class="bi bi-x-circle"></i> Absent
                            </label>

                            <input type="radio" class="btn-check" name="status_${student.id}" id="leave_${student.id}" value="leave" autocomplete="off">
                            <label class="btn btn-outline-warning" for="leave_${student.id}">
                                <i class="bi bi-clock"></i> Leave
                            </label>
                        </div>
                    </div>
                `;
                container.append(card);
            });
        });
    });

    // ===== Confirm Delete =====
    $('.confirm-delete').on('click', function(e) {
        if (!confirm('Are you sure you want to delete this item? This action cannot be undone.')) {
            e.preventDefault();
        }
    });

    // ===== Fee Payment Calculation =====
    $('#id_amount').on('input', function() {
        const amount = parseFloat($(this).val()) || 0;
        const dueFee = parseFloat($('#dueFee').val()) || 0;

        if (amount > dueFee) {
            $(this).addClass('is-invalid');
            $('#amountError').text('Amount cannot exceed due fee: $' + dueFee.toFixed(2));
        } else {
            $(this).removeClass('is-invalid');
            $('#amountError').text('');
        }
    });

    // ===== Search with Debounce =====
    let searchTimer;
    $('#searchInput').on('input', function() {
        clearTimeout(searchTimer);
        const query = $(this).val();
        searchTimer = setTimeout(function() {
            if (query.length >= 2 || query.length === 0) {
                window.location.href = window.location.pathname + '?search=' + encodeURIComponent(query);
            }
        }, 500);
    });

    // ===== Print Button =====
    $('.btn-print').on('click', function() {
        window.print();
    });

    // ===== File Upload Preview =====
    $('input[type="file"]').on('change', function() {
        const file = this.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                const preview = $(this).closest('.form-group').find('.file-preview');
                if (preview.length) {
                    if (file.type.startsWith('image/')) {
                        preview.html('<img src="' + e.target.result + '" class="img-thumbnail" style="max-height: 200px;">');
                    } else {
                        preview.html('<p><i class="bi bi-file-earmark"></i> ' + file.name + '</p>');
                    }
                }
            }.bind(this);
            reader.readAsDataURL(file);
        }
    });
});

// ===== Chart.js Global Defaults =====
Chart.defaults.font.family = "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
Chart.defaults.responsive = true;
Chart.defaults.maintainAspectRatio = false;

// ===== Initialize Charts =====
function initCharts() {
    // Donut Chart (Fee Status)
    const feeCtx = document.getElementById('feeChart');
    if (feeCtx && !feeCtx.dataset.managed) {
        new Chart(feeCtx, {
            type: 'doughnut',
            data: {
                labels: ['Paid', 'Pending', 'Overdue'],
                datasets: [{
                    data: [12, 19, 3],
                    backgroundColor: ['#1cc88a', '#f6c23e', '#e74a3b'],
                    hoverBackgroundColor: ['#17a673', '#dda20a', '#be2617'],
                    hoverBorderColor: "rgba(234, 236, 244, 1)",
                }],
            },
            options: {
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            padding: 20,
                        }
                    }
                },
                cutout: '70%',
            },
        });
    }

    // Line Chart (Monthly Attendance)
    const attendanceCtx = document.getElementById('attendanceChart');
    if (attendanceCtx) {
        const dates = JSON.parse(attendanceCtx.dataset.dates || '[]');
        const statuses = JSON.parse(attendanceCtx.dataset.statuses || '[]');

        const presentData = dates.map((d, i) => statuses[i] === 'present' ? 1 : 0);
        const absentData = dates.map((d, i) => statuses[i] === 'absent' ? 1 : 0);
        const leaveData = dates.map((d, i) => statuses[i] === 'leave' ? 1 : 0);

        new Chart(attendanceCtx, {
            type: 'line',
            data: {
                labels: dates,
                datasets: [{
                    label: 'Present',
                    data: presentData,
                    borderColor: '#1cc88a',
                    backgroundColor: 'rgba(28, 200, 138, 0.1)',
                    tension: 0.3,
                    fill: true,
                }, {
                    label: 'Absent',
                    data: absentData,
                    borderColor: '#e74a3b',
                    backgroundColor: 'rgba(231, 74, 59, 0.1)',
                    tension: 0.3,
                    fill: true,
                }, {
                    label: 'Leave',
                    data: leaveData,
                    borderColor: '#f6c23e',
                    backgroundColor: 'rgba(246, 194, 62, 0.1)',
                    tension: 0.3,
                    fill: true,
                }],
            },
            options: {
                plugins: {
                    legend: {
                        position: 'bottom',
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 1,
                        ticks: {
                            stepSize: 1,
                            callback: function(value) {
                                return value === 1 ? 'Yes' : 'No';
                            }
                        }
                    }
                }
            }
        });
    }

    // Bar Chart (Subject-wise Attendance)
    const subjectCtx = document.getElementById('subjectAttendanceChart');
    if (subjectCtx) {
        const subjects = JSON.parse(subjectCtx.dataset.subjects || '[]');
        const percentages = JSON.parse(subjectCtx.dataset.percentages || '[]');

        new Chart(subjectCtx, {
            type: 'bar',
            data: {
                labels: subjects,
                datasets: [{
                    label: 'Attendance %',
                    data: percentages,
                    backgroundColor: [
                        'rgba(78, 115, 223, 0.8)',
                        'rgba(28, 200, 138, 0.8)',
                        'rgba(246, 194, 62, 0.8)',
                        'rgba(231, 74, 59, 0.8)',
                        'rgba(54, 185, 204, 0.8)',
                    ],
                    borderColor: [
                        '#4e73df',
                        '#1cc88a',
                        '#f6c23e',
                        '#e74a3b',
                        '#36b9cc',
                    ],
                    borderWidth: 1,
                }],
            },
            options: {
                plugins: {
                    legend: {
                        display: false,
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        ticks: {
                            callback: function(value) {
                                return value + '%';
                            }
                        }
                    }
                }
            }
        });
    }
}

// Initialize charts when DOM is ready
document.addEventListener('DOMContentLoaded', initCharts);
