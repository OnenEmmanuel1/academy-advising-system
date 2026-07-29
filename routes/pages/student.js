const express = require('express');
const router = express.Router();
const db = require('../../config/db');
const { requireRole } = require('../../middleware/auth');
const { computeAcademicProgress, evaluateGraduationAudit } = require('../../engine/advsEngine');

// Apply student guard to all routes in this router
router.use(requireRole('student'));

// GET /student/dashboard
router.get('/dashboard', async (req, res) => {
  const studentId = req.session.studentId;
  try {
    const progress = await computeAcademicProgress(studentId);

    // Get student details (matric, level, advisor)
    const [students] = await db.execute(`
      SELECT s.*, u.name, u.email, adv_u.name AS advisor_name, adv_u.email AS advisor_email
      FROM students s
      JOIN users u ON s.user_id = u.id
      LEFT JOIN users adv_u ON s.advisor_id = adv_u.id
      WHERE s.id = ?
    `, [studentId]);

    const student = students[0];

    // Get active semester registration status
    const [semesters] = await db.execute(
      'SELECT * FROM semesters WHERE is_active = TRUE LIMIT 1'
    );
    const activeSemester = semesters.length > 0 ? semesters[0] : null;

    // Get recent advising sessions
    const [advisingSessions] = await db.execute(`
      SELECT ar.*, u.name AS advisor_name 
      FROM advising_records ar
      JOIN users u ON ar.advisor_id = u.id
      WHERE ar.student_id = ?
      ORDER BY ar.created_at DESC
      LIMIT 3
    `, [studentId]);

    // Get total courses count for metrics
    const [totalCourses] = await db.execute('SELECT COUNT(*) AS count FROM courses');

    res.render('student/dashboard', {
      user: req.session,
      student,
      progress,
      activeSemester,
      advisingSessions,
      totalCoursesCount: totalCourses[0].count
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load dashboard.', user: req.session });
  }
});

// GET /student/courses
router.get('/courses', async (req, res) => {
  try {
    const [courses] = await db.execute(`
      SELECT c.*, 
             GROUP_CONCAT(p.code ORDER BY p.code SEPARATOR ', ') AS prerequisites_list
      FROM courses c
      LEFT JOIN course_prerequisites cp ON c.id = cp.course_id
      LEFT JOIN courses p ON cp.prerequisite_course_id = p.id
      GROUP BY c.id
      ORDER BY c.level, c.code
    `);

    res.render('student/courses', {
      user: req.session,
      courses
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load courses catalogue.', user: req.session });
  }
});

// GET /student/registration
router.get('/registration', async (req, res) => {
  const studentId = req.session.studentId;
  try {
    // Get active semester
    const [semesters] = await db.execute(
      'SELECT * FROM semesters WHERE is_active = TRUE AND registration_open = TRUE LIMIT 1'
    );
    
    if (semesters.length === 0) {
      return res.render('student/registration', {
        user: req.session,
        activeSemester: null,
        courses: [],
        currentlyEnrolled: [],
        message: 'Course registration is currently closed.'
      });
    }
    const activeSemester = semesters[0];

    // Fetch all courses matching student's level or lower, and matching active semester ('first', 'second', 'both')
    const [studentProfile] = await db.execute('SELECT level FROM students WHERE id = ?', [studentId]);
    const studentLevel = studentProfile[0].level;

    // Fetch catalogue courses for selection
    const [courses] = await db.execute(`
      SELECT c.*, 
             GROUP_CONCAT(p.code ORDER BY p.code SEPARATOR ', ') AS prerequisites_list,
             GROUP_CONCAT(p.id ORDER BY p.code SEPARATOR ',') AS prerequisite_ids
      FROM courses c
      LEFT JOIN course_prerequisites cp ON c.id = cp.course_id
      LEFT JOIN courses p ON cp.prerequisite_course_id = p.id
      WHERE c.level <= ? AND (c.semester = ? OR c.semester = 'both')
      GROUP BY c.id
      ORDER BY c.level, c.code
    `, [studentLevel, activeSemester.semester]);

    // Format prerequisites
    const formattedCourses = courses.map(c => ({
      ...c,
      is_core: !!c.is_core,
      prerequisite_ids: c.prerequisite_ids ? c.prerequisite_ids.split(',').map(Number) : []
    }));

    // Fetch current active enrollments
    const [currentlyEnrolled] = await db.execute(
      'SELECT course_id FROM enrollments WHERE student_id = ? AND semester_id = ?',
      [studentId, activeSemester.id]
    );
    const enrolledIds = currentlyEnrolled.map(e => e.course_id);

    // Fetch completed courses (passed) to hide or display
    const [completed] = await db.execute(
      "SELECT course_id FROM enrollments WHERE student_id = ? AND grade IS NOT NULL AND grade != 'F'",
      [studentId]
    );
    const completedIds = new Set(completed.map(e => e.course_id));

    res.render('student/registration', {
      user: req.session,
      activeSemester,
      courses: formattedCourses,
      enrolledIds,
      completedIds
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load registration portal.', user: req.session });
  }
});

// GET /student/history
router.get('/history', async (req, res) => {
  const studentId = req.session.studentId;
  try {
    const progress = await computeAcademicProgress(studentId);
    
    // Sort semesters to show oldest first
    const sortedSemesters = progress.semesters.sort((a, b) => a.semester_id - b.semester_id);

    res.render('student/history', {
      user: req.session,
      progress,
      semesters: sortedSemesters
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load academic history.', user: req.session });
  }
});

// GET /student/advising
router.get('/advising', async (req, res) => {
  const studentId = req.session.studentId;
  try {
    // Get advising records
    const [records] = await db.execute(`
      SELECT ar.*, u.name AS advisor_name, u.email AS advisor_email
      FROM advising_records ar
      JOIN users u ON ar.advisor_id = u.id
      WHERE ar.student_id = ?
      ORDER BY ar.created_at DESC
    `, [studentId]);

    // Check if student has advisor
    const [studentProfile] = await db.execute(`
      SELECT s.advisor_id, u.name AS advisor_name 
      FROM students s 
      LEFT JOIN users u ON s.advisor_id = u.id 
      WHERE s.id = ?
    `, [studentId]);

    res.render('student/advising', {
      user: req.session,
      records,
      hasAdvisor: studentProfile.length > 0 && studentProfile[0].advisor_id !== null,
      advisorName: studentProfile.length > 0 ? studentProfile[0].advisor_name : null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load advising center.', user: req.session });
  }
});

// GET /student/audit
router.get('/audit', async (req, res) => {
  const studentId = req.session.studentId;
  try {
    // Get audit results
    const auditResults = await evaluateGraduationAudit(studentId);

    // Get audit history
    const [audits] = await db.execute(`
      SELECT a.*, u.name AS advisor_name 
      FROM audits a
      LEFT JOIN users u ON a.approved_by_advisor = u.id
      WHERE a.student_id = ?
      ORDER BY a.created_at DESC
    `, [studentId]);

    res.render('student/audit', {
      user: req.session,
      auditResults,
      audits
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load graduation audit portal.', user: req.session });
  }
});

module.exports = router;
