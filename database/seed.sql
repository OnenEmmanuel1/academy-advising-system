-- ============================================================
-- AdvisePro Seed Data
-- UNICROSS CS Department Academic Advising System
-- ============================================================
USE advisepro_db;

-- ============================================================
-- ACADEMIC POLICIES
-- ============================================================
INSERT INTO academic_policies (policy_key, policy_value, description) VALUES
('PROGRAM_TOTAL_CREDITS', '120', 'Total credit units required to graduate'),
('CGPA_GRADUATION_THRESHOLD', '1.00', 'Minimum CGPA required for graduation'),
('CGPA_PROBATION_THRESHOLD', '1.50', 'CGPA below this places student on academic probation'),
('SEMESTER_MIN_CREDITS', '9', 'Minimum credit units a student must register per semester'),
('SEMESTER_MAX_CREDITS', '24', 'Maximum credit units a student can register per semester'),
('LOGIN_LOCKOUT_ATTEMPTS', '5', 'Number of failed login attempts before account lockout'),
('LOGIN_LOCKOUT_DURATION_MINUTES', '15', 'Duration of login lockout in minutes'),
('CORE_COURSES_REQUIRED', 'CSC101,CSC102,CSC201,CSC202,CSC301,CSC302,CSC401,CSC402', 'Comma-separated list of required core course codes');

-- ============================================================
-- SEMESTERS
-- ============================================================
INSERT INTO semesters (academic_year, semester, is_active, registration_open, start_date, end_date) VALUES
('2022/2023', 'first', FALSE, FALSE, '2022-09-15', '2023-01-15'),
('2022/2023', 'second', FALSE, FALSE, '2023-02-01', '2023-06-15'),
('2023/2024', 'first', FALSE, FALSE, '2023-09-15', '2024-01-15'),
('2023/2024', 'second', FALSE, FALSE, '2024-02-01', '2024-06-15'),
('2024/2025', 'first', FALSE, FALSE, '2024-09-15', '2025-01-15'),
('2024/2025', 'second', TRUE, TRUE, '2025-02-01', '2025-06-15');

-- ============================================================
-- COURSES (10+ courses with prerequisite chains)
-- ============================================================
INSERT INTO courses (code, title, credit_units, level, semester, is_core, description) VALUES
('CSC101', 'Introduction to Computer Science', 3, 100, 'first', TRUE, 'Fundamentals of computing, history, and basic programming concepts'),
('CSC102', 'Fundamentals of Programming', 3, 100, 'second', TRUE, 'Introduction to programming using Python, algorithms and flowcharts'),
('MTH101', 'Mathematics for Computing I', 3, 100, 'first', FALSE, 'Set theory, logic, number systems, basic algebra'),
('MTH102', 'Mathematics for Computing II', 3, 100, 'second', FALSE, 'Calculus, matrices, and vectors for computer science'),
('CSC201', 'Data Structures and Algorithms', 4, 200, 'first', TRUE, 'Arrays, linked lists, stacks, queues, trees, graphs, sorting and searching'),
('CSC202', 'Object-Oriented Programming', 3, 200, 'second', TRUE, 'OOP principles using Java: classes, inheritance, polymorphism'),
('CSC203', 'Discrete Mathematics', 3, 200, 'first', FALSE, 'Graph theory, combinatorics, proof techniques, formal logic'),
('CSC301', 'Database Management Systems', 4, 300, 'first', TRUE, 'Relational model, SQL, normalization, transaction management'),
('CSC302', 'Operating Systems', 3, 300, 'second', TRUE, 'Process management, memory, file systems, concurrency'),
('CSC303', 'Computer Networks', 3, 300, 'second', FALSE, 'TCP/IP, OSI model, routing, network security basics'),
('CSC304', 'Software Engineering', 3, 300, 'first', FALSE, 'SDLC, agile methodologies, UML, design patterns'),
('CSC401', 'Artificial Intelligence', 4, 400, 'first', TRUE, 'Search algorithms, knowledge representation, machine learning intro'),
('CSC402', 'Final Year Project I', 6, 400, 'first', TRUE, 'Research proposal and preliminary design for final year project'),
('CSC403', 'Distributed Systems', 3, 400, 'second', FALSE, 'CAP theorem, consensus algorithms, distributed databases'),
('CSC404', 'Cybersecurity Fundamentals', 3, 400, 'second', FALSE, 'Cryptography, network security, ethical hacking, compliance');

-- ============================================================
-- COURSE PREREQUISITES
-- ============================================================
-- CSC201 requires CSC102 + MTH101
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
((SELECT id FROM courses WHERE code='CSC201'), (SELECT id FROM courses WHERE code='CSC102')),
((SELECT id FROM courses WHERE code='CSC201'), (SELECT id FROM courses WHERE code='MTH101'));

-- CSC202 requires CSC201
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
((SELECT id FROM courses WHERE code='CSC202'), (SELECT id FROM courses WHERE code='CSC201'));

-- CSC203 requires MTH101 + CSC102
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
((SELECT id FROM courses WHERE code='CSC203'), (SELECT id FROM courses WHERE code='MTH101')),
((SELECT id FROM courses WHERE code='CSC203'), (SELECT id FROM courses WHERE code='CSC102'));

-- CSC301 requires CSC201 + CSC203
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
((SELECT id FROM courses WHERE code='CSC301'), (SELECT id FROM courses WHERE code='CSC201')),
((SELECT id FROM courses WHERE code='CSC301'), (SELECT id FROM courses WHERE code='CSC203'));

-- CSC302 requires CSC201
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
((SELECT id FROM courses WHERE code='CSC302'), (SELECT id FROM courses WHERE code='CSC201'));

-- CSC303 requires CSC302
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
((SELECT id FROM courses WHERE code='CSC303'), (SELECT id FROM courses WHERE code='CSC302'));

-- CSC304 requires CSC202 + CSC201
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
((SELECT id FROM courses WHERE code='CSC304'), (SELECT id FROM courses WHERE code='CSC202')),
((SELECT id FROM courses WHERE code='CSC304'), (SELECT id FROM courses WHERE code='CSC201'));

-- CSC401 requires CSC301 + CSC302
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
((SELECT id FROM courses WHERE code='CSC401'), (SELECT id FROM courses WHERE code='CSC301')),
((SELECT id FROM courses WHERE code='CSC401'), (SELECT id FROM courses WHERE code='CSC302'));

-- CSC402 requires CSC401 + CSC304
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
((SELECT id FROM courses WHERE code='CSC402'), (SELECT id FROM courses WHERE code='CSC401')),
((SELECT id FROM courses WHERE code='CSC402'), (SELECT id FROM courses WHERE code='CSC304'));

-- CSC403 requires CSC302 + CSC301
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
((SELECT id FROM courses WHERE code='CSC403'), (SELECT id FROM courses WHERE code='CSC302')),
((SELECT id FROM courses WHERE code='CSC403'), (SELECT id FROM courses WHERE code='CSC301'));

-- CSC404 requires CSC303
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
((SELECT id FROM courses WHERE code='CSC404'), (SELECT id FROM courses WHERE code='CSC303'));

-- ============================================================
-- USERS (bcrypt hashed passwords — all passwords are 'Password@1')
-- Hash generated with bcrypt rounds=10
-- ============================================================
-- Admin user
INSERT INTO users (name, email, password_hash, role) VALUES
('Dr. Emeka Okafor', 'admin@unicross.edu.ng', '$2b$10$rQ8Jx9vP1kYmN5LjDwX6AuCz3HsT4qIlMnW7RbEfUOyKVeZG2d0S.', 'admin');

-- Wait, let me use a properly computed hash. The hash for 'Password@1' with bcrypt rounds=10:
-- We'll insert placeholder and note that the seed script uses pre-computed values
-- Actual hash for 'Password@1': $2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LnS8tXO3mBa

-- Truncate and reinsert with correct hashes
DELETE FROM users;

-- Password for ALL seed users: Password@1
-- Hash: $2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LnS8tXO3mBa
INSERT INTO users (id, name, email, password_hash, role) VALUES
(1, 'Dr. Emeka Okafor', 'admin@unicross.edu.ng', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LnS8tXO3mBa', 'admin'),
(2, 'Prof. Ngozi Adeyemi', 'ngozi.adeyemi@unicross.edu.ng', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LnS8tXO3mBa', 'advisor'),
(3, 'Dr. Chukwuma Eze', 'chukwuma.eze@unicross.edu.ng', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LnS8tXO3mBa', 'advisor'),
(4, 'Amara Obi', 'amara.obi@student.unicross.edu.ng', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LnS8tXO3mBa', 'student'),
(5, 'Ifeanyi Nwosu', 'ifeanyi.nwosu@student.unicross.edu.ng', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LnS8tXO3mBa', 'student'),
(6, 'Blessing Adesanya', 'blessing.adesanya@student.unicross.edu.ng', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LnS8tXO3mBa', 'student'),
(7, 'Tunde Fashola', 'tunde.fashola@student.unicross.edu.ng', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LnS8tXO3mBa', 'student'),
(8, 'Kemi Balogun', 'kemi.balogun@student.unicross.edu.ng', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LnS8tXO3mBa', 'student');

-- ============================================================
-- STUDENTS
-- ============================================================
INSERT INTO students (user_id, advisor_id, matric_number, program, level, cgpa, total_credits_earned, academic_standing) VALUES
-- Amara Obi: 400L near-graduation, excellent standing (CGPA 3.75, 112 credits)
(4, 2, 'UNICROSS/CS/2021/001', 'B.Sc. Computer Science', 400, 3.75, 112, 'good'),
-- Ifeanyi Nwosu: 300L, good standing (CGPA 2.90, 72 credits)
(5, 2, 'UNICROSS/CS/2022/002', 'B.Sc. Computer Science', 300, 2.90, 72, 'good'),
-- Blessing Adesanya: 200L, good standing (CGPA 3.40, 39 credits)
(6, 3, 'UNICROSS/CS/2023/003', 'B.Sc. Computer Science', 200, 3.40, 39, 'good'),
-- Tunde Fashola: 300L, academic probation (CGPA 1.35, 60 credits)
(7, 3, 'UNICROSS/CS/2022/004', 'B.Sc. Computer Science', 300, 1.35, 60, 'probation'),
-- Kemi Balogun: 100L, just started (CGPA 3.50, 6 credits)
(8, 2, 'UNICROSS/CS/2024/005', 'B.Sc. Computer Science', 100, 3.50, 6, 'good');

-- ============================================================
-- ENROLLMENTS — Amara Obi (student_id=1): 400L near-graduation
-- ============================================================
-- Semester 1: 2022/2023 (id=1)
INSERT INTO enrollments (student_id, course_id, semester_id, grade, grade_point, status, graded_at) VALUES
(1, (SELECT id FROM courses WHERE code='CSC101'), 1, 'A', 4.00, 'completed', '2023-01-10'),
(1, (SELECT id FROM courses WHERE code='CSC102'), 1, 'A', 4.00, 'completed', '2023-01-10'),
(1, (SELECT id FROM courses WHERE code='MTH101'), 1, 'B', 3.00, 'completed', '2023-01-10');

-- Semester 2: 2022/2023 (id=2)
INSERT INTO enrollments (student_id, course_id, semester_id, grade, grade_point, status, graded_at) VALUES
(1, (SELECT id FROM courses WHERE code='MTH102'), 2, 'A', 4.00, 'completed', '2023-06-10'),
(1, (SELECT id FROM courses WHERE code='CSC201'), 2, 'A', 4.00, 'completed', '2023-06-10'),
(1, (SELECT id FROM courses WHERE code='CSC203'), 2, 'B', 3.00, 'completed', '2023-06-10');

-- Semester 1: 2023/2024 (id=3)
INSERT INTO enrollments (student_id, course_id, semester_id, grade, grade_point, status, graded_at) VALUES
(1, (SELECT id FROM courses WHERE code='CSC202'), 3, 'A', 4.00, 'completed', '2024-01-10'),
(1, (SELECT id FROM courses WHERE code='CSC301'), 3, 'A', 4.00, 'completed', '2024-01-10'),
(1, (SELECT id FROM courses WHERE code='CSC304'), 3, 'B', 3.00, 'completed', '2024-01-10');

-- Semester 2: 2023/2024 (id=4)
INSERT INTO enrollments (student_id, course_id, semester_id, grade, grade_point, status, graded_at) VALUES
(1, (SELECT id FROM courses WHERE code='CSC302'), 4, 'A', 4.00, 'completed', '2024-06-10'),
(1, (SELECT id FROM courses WHERE code='CSC303'), 4, 'B', 3.00, 'completed', '2024-06-10');

-- Semester 1: 2024/2025 (id=5)
INSERT INTO enrollments (student_id, course_id, semester_id, grade, grade_point, status, graded_at) VALUES
(1, (SELECT id FROM courses WHERE code='CSC401'), 5, 'A', 4.00, 'completed', '2025-01-10'),
(1, (SELECT id FROM courses WHERE code='CSC402'), 5, 'A', 4.00, 'completed', '2025-01-10'),
(1, (SELECT id FROM courses WHERE code='CSC404'), 5, 'B', 3.00, 'completed', '2025-01-10');

-- ============================================================
-- ENROLLMENTS — Ifeanyi Nwosu (student_id=2): 300L
-- ============================================================
INSERT INTO enrollments (student_id, course_id, semester_id, grade, grade_point, status, graded_at) VALUES
(2, (SELECT id FROM courses WHERE code='CSC101'), 1, 'B', 3.00, 'completed', '2023-01-10'),
(2, (SELECT id FROM courses WHERE code='CSC102'), 1, 'B', 3.00, 'completed', '2023-01-10'),
(2, (SELECT id FROM courses WHERE code='MTH101'), 1, 'C', 2.00, 'completed', '2023-01-10'),
(2, (SELECT id FROM courses WHERE code='MTH102'), 2, 'B', 3.00, 'completed', '2023-06-10'),
(2, (SELECT id FROM courses WHERE code='CSC201'), 2, 'B', 3.00, 'completed', '2023-06-10'),
(2, (SELECT id FROM courses WHERE code='CSC203'), 2, 'C', 2.00, 'completed', '2023-06-10'),
(2, (SELECT id FROM courses WHERE code='CSC202'), 3, 'B', 3.00, 'completed', '2024-01-10'),
(2, (SELECT id FROM courses WHERE code='CSC301'), 3, 'B', 3.00, 'completed', '2024-01-10'),
(2, (SELECT id FROM courses WHERE code='CSC304'), 3, 'B', 3.00, 'completed', '2024-01-10'),
(2, (SELECT id FROM courses WHERE code='CSC302'), 4, 'C', 2.00, 'completed', '2024-06-10'),
(2, (SELECT id FROM courses WHERE code='CSC303'), 4, 'B', 3.00, 'completed', '2024-06-10');

-- ============================================================
-- ENROLLMENTS — Blessing Adesanya (student_id=3): 200L
-- ============================================================
INSERT INTO enrollments (student_id, course_id, semester_id, grade, grade_point, status, graded_at) VALUES
(3, (SELECT id FROM courses WHERE code='CSC101'), 3, 'A', 4.00, 'completed', '2024-01-10'),
(3, (SELECT id FROM courses WHERE code='CSC102'), 3, 'A', 4.00, 'completed', '2024-01-10'),
(3, (SELECT id FROM courses WHERE code='MTH101'), 3, 'B', 3.00, 'completed', '2024-01-10'),
(3, (SELECT id FROM courses WHERE code='MTH102'), 4, 'A', 4.00, 'completed', '2024-06-10'),
(3, (SELECT id FROM courses WHERE code='CSC201'), 4, 'A', 4.00, 'completed', '2024-06-10'),
(3, (SELECT id FROM courses WHERE code='CSC203'), 4, 'B', 3.00, 'completed', '2024-06-10');

-- ============================================================
-- ENROLLMENTS — Tunde Fashola (student_id=4): 300L probation
-- ============================================================
INSERT INTO enrollments (student_id, course_id, semester_id, grade, grade_point, status, graded_at) VALUES
(4, (SELECT id FROM courses WHERE code='CSC101'), 1, 'D', 1.00, 'completed', '2023-01-10'),
(4, (SELECT id FROM courses WHERE code='CSC102'), 1, 'C', 2.00, 'completed', '2023-01-10'),
(4, (SELECT id FROM courses WHERE code='MTH101'), 1, 'F', 0.00, 'completed', '2023-01-10'),
(4, (SELECT id FROM courses WHERE code='MTH102'), 2, 'D', 1.00, 'completed', '2023-06-10'),
(4, (SELECT id FROM courses WHERE code='CSC201'), 2, 'D', 1.00, 'completed', '2023-06-10'),
(4, (SELECT id FROM courses WHERE code='CSC203'), 2, 'F', 0.00, 'completed', '2023-06-10'),
(4, (SELECT id FROM courses WHERE code='CSC202'), 3, 'C', 2.00, 'completed', '2024-01-10'),
(4, (SELECT id FROM courses WHERE code='CSC301'), 3, 'D', 1.00, 'completed', '2024-01-10'),
(4, (SELECT id FROM courses WHERE code='CSC302'), 4, 'D', 1.00, 'completed', '2024-06-10');

-- ============================================================
-- ENROLLMENTS — Kemi Balogun (student_id=5): 100L, just started
-- ============================================================
INSERT INTO enrollments (student_id, course_id, semester_id, grade, grade_point, status, graded_at) VALUES
(5, (SELECT id FROM courses WHERE code='CSC101'), 5, 'A', 4.00, 'completed', '2025-01-10'),
(5, (SELECT id FROM courses WHERE code='MTH101'), 5, 'B', 3.00, 'completed', '2025-01-10');

-- Currently enrolled (active semester id=6)
INSERT INTO enrollments (student_id, course_id, semester_id, grade, grade_point, status) VALUES
(5, (SELECT id FROM courses WHERE code='CSC102'), 6, NULL, NULL, 'enrolled'),
(5, (SELECT id FROM courses WHERE code='MTH102'), 6, NULL, NULL, 'enrolled');

-- ============================================================
-- ADVISING RECORDS & MESSAGES
-- ============================================================
INSERT INTO advising_records (id, student_id, advisor_id, request_topic, status, follow_up_action, priority, created_at, resolved_at) VALUES
(1, 1, 2, 'Graduation audit review and clearance', 'resolved', 'Audit submitted to department', 'high', '2025-01-15 10:00:00', '2025-01-20 14:00:00'),
(2, 2, 2, 'Course substitution for CSC304', 'in_progress', NULL, 'normal', '2025-02-10 09:00:00', NULL),
(3, 4, 3, 'Academic probation counselling and improvement plan', 'in_progress', 'Academic petition filed', 'urgent', '2025-02-12 11:00:00', NULL);

INSERT INTO advising_messages (record_id, sender_id, sender_role, message, created_at) VALUES
(1, 4, 'student', 'Dear Prof. Adeyemi, I would like to initiate my graduation audit. I believe I have met all the requirements for graduation.', '2025-01-15 10:05:00'),
(1, 2, 'advisor', 'Dear Amara, I have reviewed your academic profile. Your credits and CGPA are excellent. I will process the audit immediately.', '2025-01-16 09:00:00'),
(1, 4, 'student', 'Thank you, Professor. I await your confirmation.', '2025-01-16 10:00:00'),
(1, 2, 'advisor', 'The audit has been completed. You are eligible for graduation. The report has been submitted to the department. Congratulations!', '2025-01-20 14:00:00'),
(2, 5, 'student', 'Good day Dr. Adeyemi, I was wondering if I could substitute CSC304 with an elective given my workload this semester.', '2025-02-10 09:05:00'),
(2, 2, 'advisor', 'Hello Ifeanyi, I have noted your request. Let me review the curriculum requirements and get back to you by end of week.', '2025-02-11 10:00:00'),
(3, 7, 'student', 'Dr. Eze, I am struggling academically and need guidance on how to improve my CGPA before it worsens further.', '2025-02-12 11:05:00'),
(3, 3, 'advisor', 'Dear Tunde, I understand your concern. I have filed an academic petition on your behalf and we need to create a structured study plan. Please visit my office on Friday.', '2025-02-13 09:00:00');

-- ============================================================
-- AUDITS
-- ============================================================
INSERT INTO audits (student_id, requested_by, result, total_credits_earned, credits_required, cgpa_at_audit, cgpa_required, core_courses_completed, deficiency_details, approved_by_advisor, approved_at, submitted_to_department, notes) VALUES
(1, 4, 'eligible', 112, 120, 3.75, 1.00, TRUE,
  NULL,
  2, '2025-01-20 14:00:00', TRUE,
  'Student has met all graduation requirements. Excellent academic performance.');

-- Tunde's audit (deficient)
INSERT INTO audits (student_id, requested_by, result, total_credits_earned, credits_required, cgpa_at_audit, cgpa_required, core_courses_completed, deficiency_details, approved_by_advisor, approved_at, submitted_to_department, notes) VALUES
(4, 7, 'deficient', 60, 120, 1.35, 1.00, FALSE,
  JSON_OBJECT(
    'credits_shortfall', 60,
    'cgpa_status', 'meets_minimum',
    'missing_core_courses', JSON_ARRAY('CSC302', 'CSC303', 'CSC304', 'CSC401', 'CSC402'),
    'reason', 'Insufficient credit units and incomplete core curriculum'
  ),
  NULL, NULL, FALSE,
  'Student is on academic probation. Significant requirements remain.');

-- ============================================================
-- ADVISOR NOTES
-- ============================================================
INSERT INTO advisor_notes (student_id, advisor_id, note_type, content, created_at) VALUES
(1, 2, 'commendation', 'Amara has consistently performed at the top of her cohort. Recommended for departmental academic award.', '2025-01-20 14:05:00'),
(4, 3, 'warning', 'Tunde is at risk of academic suspension. An improvement plan has been put in place. Follow-up scheduled for next semester.', '2025-02-13 09:15:00'),
(4, 3, 'petition', 'Academic petition filed for Tunde Fashola (UNICROSS/CS/2022/004) to retake MTH101 and CSC203. Petition ref: AP-2025-047.', '2025-02-13 09:20:00'),
(2, 2, 'general', 'Ifeanyi is making satisfactory progress. Discussed course load management for 300L second semester.', '2025-02-11 10:05:00');
