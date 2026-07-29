-- ============================================================
-- AdvisePro Database Schema
-- UNICROSS CS Department Academic Advising System
-- ============================================================

CREATE DATABASE IF NOT EXISTS advisepro_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE advisepro_db;

-- ============================================================
-- USERS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student', 'advisor', 'admin') NOT NULL DEFAULT 'student',
  failed_login_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- STUDENTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS students (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  advisor_id INT UNSIGNED NULL,
  matric_number VARCHAR(20) NOT NULL UNIQUE,
  program VARCHAR(100) NOT NULL DEFAULT 'B.Sc. Computer Science',
  level TINYINT UNSIGNED NOT NULL DEFAULT 100,
  cgpa DECIMAL(4,2) NOT NULL DEFAULT 0.00,
  total_credits_earned INT UNSIGNED NOT NULL DEFAULT 0,
  academic_standing ENUM('good','probation','suspension') NOT NULL DEFAULT 'good',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (advisor_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ============================================================
-- ACADEMIC POLICIES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS academic_policies (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  policy_key VARCHAR(100) NOT NULL UNIQUE,
  policy_value VARCHAR(255) NOT NULL,
  description TEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- COURSES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS courses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  credit_units TINYINT UNSIGNED NOT NULL DEFAULT 3,
  level SMALLINT UNSIGNED NOT NULL DEFAULT 100,
  semester ENUM('first', 'second', 'both') NOT NULL DEFAULT 'first',
  is_core BOOLEAN NOT NULL DEFAULT TRUE,
  department VARCHAR(100) NOT NULL DEFAULT 'Computer Science',
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- COURSE PREREQUISITES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS course_prerequisites (
  course_id INT UNSIGNED NOT NULL,
  prerequisite_course_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (course_id, prerequisite_course_id),
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  FOREIGN KEY (prerequisite_course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- SEMESTERS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS semesters (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  academic_year VARCHAR(20) NOT NULL,
  semester ENUM('first', 'second') NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  registration_open BOOLEAN NOT NULL DEFAULT FALSE,
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_semester (academic_year, semester)
) ENGINE=InnoDB;

-- ============================================================
-- ENROLLMENTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS enrollments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  course_id INT UNSIGNED NOT NULL,
  semester_id INT UNSIGNED NOT NULL,
  grade VARCHAR(2) NULL DEFAULT NULL COMMENT 'A, B, C, D, F or NULL if in progress',
  grade_point DECIMAL(3,2) NULL DEFAULT NULL,
  status ENUM('enrolled','completed','dropped','withdrawn') NOT NULL DEFAULT 'enrolled',
  enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  graded_at TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY unique_enrollment (student_id, course_id, semester_id),
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- ADVISING RECORDS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS advising_records (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  advisor_id INT UNSIGNED NOT NULL,
  request_topic VARCHAR(255) NOT NULL,
  status ENUM('pending','in_progress','resolved','closed') NOT NULL DEFAULT 'pending',
  follow_up_action VARCHAR(255) NULL DEFAULT NULL,
  follow_up_notes TEXT NULL DEFAULT NULL,
  priority ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL DEFAULT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  FOREIGN KEY (advisor_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- ADVISING MESSAGES TABLE (normalized messages sub-table)
-- ============================================================
CREATE TABLE IF NOT EXISTS advising_messages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  record_id INT UNSIGNED NOT NULL,
  sender_id INT UNSIGNED NOT NULL,
  sender_role ENUM('student', 'advisor') NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (record_id) REFERENCES advising_records(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- AUDITS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS audits (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  requested_by INT UNSIGNED NOT NULL COMMENT 'user_id of requester',
  result ENUM('eligible','deficient','pending_review') NOT NULL DEFAULT 'pending_review',
  total_credits_earned INT UNSIGNED NOT NULL DEFAULT 0,
  credits_required INT UNSIGNED NOT NULL DEFAULT 120,
  cgpa_at_audit DECIMAL(4,2) NOT NULL DEFAULT 0.00,
  cgpa_required DECIMAL(4,2) NOT NULL DEFAULT 1.00,
  core_courses_completed BOOLEAN NOT NULL DEFAULT FALSE,
  deficiency_details JSON NULL DEFAULT NULL,
  approved_by_advisor INT UNSIGNED NULL DEFAULT NULL,
  approved_at TIMESTAMP NULL DEFAULT NULL,
  submitted_to_department BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NULL DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (approved_by_advisor) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ============================================================
-- ADVISOR NOTES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS advisor_notes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  advisor_id INT UNSIGNED NOT NULL,
  note_type ENUM('general','petition','substitution','warning','commendation') NOT NULL DEFAULT 'general',
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  FOREIGN KEY (advisor_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX idx_enrollments_student ON enrollments(student_id);
CREATE INDEX idx_enrollments_course ON enrollments(course_id);
CREATE INDEX idx_advising_student ON advising_records(student_id);
CREATE INDEX idx_advising_advisor ON advising_records(advisor_id);
CREATE INDEX idx_audits_student ON audits(student_id);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_students_advisor ON students(advisor_id);
