const express = require('express');
const router = express.Router();
const db = require('../../config/db');
const { requireRole } = require('../../middleware/auth');

// Apply admin guard to admin pages
router.use(requireRole('admin'));

// GET /admin/dashboard
router.get('/dashboard', async (req, res) => {
  try {
    const [studentsCount] = await db.execute('SELECT COUNT(*) AS count FROM students');
    const [advisorsCount] = await db.execute("SELECT COUNT(*) AS count FROM users WHERE role = 'advisor'");
    const [coursesCount] = await db.execute('SELECT COUNT(*) AS count FROM courses');
    const [auditsCount] = await db.execute('SELECT COUNT(*) AS count FROM audits');
    const [pendingAudits] = await db.execute("SELECT COUNT(*) AS count FROM audits WHERE result = 'pending_review'");
    
    // Get list of active semesters
    const [activeSemesters] = await db.execute('SELECT * FROM semesters WHERE is_active = TRUE LIMIT 1');
    const activeSemester = activeSemesters.length > 0 ? activeSemesters[0] : null;

    res.render('admin/dashboard', {
      user: req.session,
      stats: {
        students: studentsCount[0].count,
        advisors: advisorsCount[0].count,
        courses: coursesCount[0].count,
        audits: auditsCount[0].count,
        pendingAudits: pendingAudits[0].count
      },
      activeSemester
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load administrator dashboard.', user: req.session });
  }
});

// GET /admin/courses
router.get('/courses', async (req, res) => {
  try {
    const [courses] = await db.execute(`
      SELECT c.*, 
             GROUP_CONCAT(p.code ORDER BY p.code SEPARATOR ', ') AS prerequisites_list,
             GROUP_CONCAT(p.id ORDER BY p.code SEPARATOR ',') AS prerequisite_ids
      FROM courses c
      LEFT JOIN course_prerequisites cp ON c.id = cp.course_id
      LEFT JOIN courses p ON cp.prerequisite_course_id = p.id
      GROUP BY c.id
      ORDER BY c.level, c.code
    `);

    // Parse prerequisites into formats EJS can consume
    const formattedCourses = courses.map(c => ({
      ...c,
      is_core: !!c.is_core,
      prerequisites: c.prerequisites_list ? c.prerequisites_list.split(', ') : [],
      prerequisite_ids: c.prerequisite_ids ? c.prerequisite_ids.split(',').map(Number) : []
    }));

    res.render('admin/courses', {
      user: req.session,
      courses: formattedCourses
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load courses catalogue.', user: req.session });
  }
});

// GET /admin/users
router.get('/users', async (req, res) => {
  try {
    const [users] = await db.execute(`
      SELECT u.id, u.name, u.email, u.role, u.failed_login_attempts, u.locked_until, u.created_at,
             s.id AS student_id, s.matric_number, s.level, s.cgpa, s.program, s.advisor_id, adv.name AS advisor_name
      FROM users u
      LEFT JOIN students s ON u.id = s.user_id
      LEFT JOIN users adv ON s.advisor_id = adv.id
      ORDER BY u.role, u.name
    `);

    const [advisors] = await db.execute("SELECT id, name FROM users WHERE role = 'advisor' ORDER BY name");

    res.render('admin/users', {
      user: req.session,
      users,
      advisors
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load user management console.', user: req.session });
  }
});

// GET /admin/policies
router.get('/policies', async (req, res) => {
  try {
    const [policies] = await db.execute('SELECT * FROM academic_policies');
    const [semesters] = await db.execute('SELECT * FROM semesters ORDER BY academic_year DESC, semester DESC');

    res.render('admin/policies', {
      user: req.session,
      policies,
      semesters
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load policy configurations.', user: req.session });
  }
});

// GET /admin/reports
router.get('/reports', async (req, res) => {
  try {
    // 1. At risk students count and list
    const [atRisk] = await db.execute(`
      SELECT s.matric_number, s.level, s.cgpa, s.academic_standing, u.name AS student_name, adv.name AS advisor_name
      FROM students s
      JOIN users u ON s.user_id = u.id
      LEFT JOIN users adv ON s.advisor_id = adv.id
      WHERE s.cgpa < 2.00 OR s.academic_standing = 'probation'
      ORDER BY s.cgpa ASC
    `);

    // 2. Advising volume statistics
    const [totalSessions] = await db.execute('SELECT COUNT(*) AS count FROM advising_records');
    const [pendingSessions] = await db.execute("SELECT COUNT(*) AS count FROM advising_records WHERE status = 'pending'");
    const [resolvedSessions] = await db.execute("SELECT COUNT(*) AS count FROM advising_records WHERE status = 'resolved'");

    // 3. Advisor workload
    const [advisorStats] = await db.execute(`
      SELECT adv.name AS advisor_name, COUNT(r.id) AS total_sessions,
             SUM(CASE WHEN r.status = 'resolved' THEN 1 ELSE 0 END) AS resolved_sessions
      FROM users adv
      LEFT JOIN advising_records r ON adv.id = r.advisor_id
      WHERE adv.role = 'advisor'
      GROUP BY adv.id
    `);

    // 4. Graduation audit pass/fail rates
    const [eligible] = await db.execute("SELECT COUNT(*) AS count FROM audits WHERE result = 'eligible'");
    const [deficient] = await db.execute("SELECT COUNT(*) AS count FROM audits WHERE result = 'deficient'");
    const [pendingAudits] = await db.execute("SELECT COUNT(*) AS count FROM audits WHERE result = 'pending_review'");

    res.render('admin/reports', {
      user: req.session,
      atRisk,
      stats: {
        totalSessions: totalSessions[0].count,
        pendingSessions: pendingSessions[0].count,
        resolvedSessions: resolvedSessions[0].count,
        eligible: eligible[0].count,
        deficient: deficient[0].count,
        pendingAudits: pendingAudits[0].count
      },
      advisorStats
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load department reports.', user: req.session });
  }
});

module.exports = router;
