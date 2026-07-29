const express = require('express');
const router = express.Router();
const db = require('../../config/db');
const { requireRole } = require('../../middleware/auth');
const { computeAcademicProgress, evaluateGraduationAudit } = require('../../engine/advsEngine');

// Apply advisor guard to advisor pages
router.use(requireRole('advisor'));

// GET /advisor/dashboard
router.get('/dashboard', async (req, res) => {
  const advisorId = req.session.userId;
  try {
    // 1. Fetch assigned students
    const [students] = await db.execute(`
      SELECT s.*, u.name, u.email, u.id AS student_user_id
      FROM students s
      JOIN users u ON s.user_id = u.id
      WHERE s.advisor_id = ?
      ORDER BY s.level DESC, u.name ASC
    `, [advisorId]);

    // 2. Fetch pending advising requests count
    const [pendingRequests] = await db.execute(
      "SELECT COUNT(*) AS count FROM advising_records WHERE advisor_id = ? AND status = 'pending'",
      [advisorId]
    );

    // 3. Fetch graduation audits pending review
    const [pendingAudits] = await db.execute(`
      SELECT a.*, u.name AS student_name, s.matric_number
      FROM audits a
      JOIN students s ON a.student_id = s.id
      JOIN users u ON s.user_id = u.id
      WHERE s.advisor_id = ? AND a.result = 'pending_review'
      ORDER BY a.created_at DESC
    `, [advisorId]);

    res.render('advisor/dashboard', {
      user: req.session,
      students,
      pendingRequestsCount: pendingRequests[0].count,
      pendingAudits
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load advisor dashboard.', user: req.session });
  }
});

// GET /advisor/student-profile/:id
router.get('/student-profile/:id', async (req, res) => {
  const studentId = req.params.id;
  const advisorId = req.session.userId;
  try {
    // Verify assignment or admin role
    const [studentCheck] = await db.execute(
      'SELECT id, advisor_id FROM students WHERE id = ?',
      [studentId]
    );

    if (studentCheck.length === 0) {
      return res.status(404).render('error', { message: 'Student profile not found.', user: req.session });
    }

    if (studentCheck[0].advisor_id !== advisorId) {
      return res.status(403).render('error', { message: 'Access denied: student is not assigned to you.', user: req.session });
    }

    // Recalculate and compute progress
    const progress = await computeAcademicProgress(studentId);

    // Get complete student profile details
    const [students] = await db.execute(`
      SELECT s.*, u.name, u.email, u.created_at AS user_created_at
      FROM students s
      JOIN users u ON s.user_id = u.id
      WHERE s.id = ?
    `, [studentId]);
    const student = students[0];

    // Fetch advisor notes
    const [notes] = await db.execute(`
      SELECT an.*, u.name AS advisor_name 
      FROM advisor_notes an
      JOIN users u ON an.advisor_id = u.id
      WHERE an.student_id = ?
      ORDER BY an.created_at DESC
    `, [studentId]);

    // Fetch advising session history
    const [advisingSessions] = await db.execute(`
      SELECT ar.*, u.name AS advisor_name 
      FROM advising_records ar
      JOIN users u ON ar.advisor_id = u.id
      WHERE ar.student_id = ?
      ORDER BY ar.created_at DESC
    `, [studentId]);

    // Fetch audit history
    const [audits] = await db.execute(`
      SELECT a.*, u.name AS reviewer_name 
      FROM audits a
      LEFT JOIN users u ON a.approved_by_advisor = u.id
      WHERE a.student_id = ?
      ORDER BY a.created_at DESC
    `, [studentId]);

    // Run tentative graduation audit evaluation to display live warning status
    const liveAudit = await evaluateGraduationAudit(studentId);

    res.render('advisor/student-profile', {
      user: req.session,
      student,
      progress,
      notes,
      advisingSessions,
      audits,
      liveAudit
    });

  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load student profile.', user: req.session });
  }
});

// GET /advisor/advising
router.get('/advising', async (req, res) => {
  const advisorId = req.session.userId;
  try {
    const [records] = await db.execute(`
      SELECT ar.*, u.name AS student_name, s.matric_number
      FROM advising_records ar
      JOIN students s ON ar.student_id = s.id
      JOIN users u ON s.user_id = u.id
      WHERE ar.advisor_id = ?
      ORDER BY ar.status = 'pending' DESC, ar.created_at DESC
    `, [advisorId]);

    res.render('advisor/advising', {
      user: req.session,
      records
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load advising dashboard.', user: req.session });
  }
});

// GET /advisor/audit-review
router.get('/audit-review', async (req, res) => {
  const advisorId = req.session.userId;
  try {
    const [pendingAudits] = await db.execute(`
      SELECT a.*, u.name AS student_name, s.matric_number, s.level
      FROM audits a
      JOIN students s ON a.student_id = s.id
      JOIN users u ON s.user_id = u.id
      WHERE s.advisor_id = ? AND a.result = 'pending_review'
      ORDER BY a.created_at DESC
    `, [advisorId]);

    const [pastAudits] = await db.execute(`
      SELECT a.*, u.name AS student_name, s.matric_number, s.level
      FROM audits a
      JOIN students s ON a.student_id = s.id
      JOIN users u ON s.user_id = u.id
      WHERE s.advisor_id = ? AND a.result != 'pending_review'
      ORDER BY a.created_at DESC
    `, [advisorId]);

    res.render('advisor/audit-review', {
      user: req.session,
      pendingAudits,
      pastAudits
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Failed to load audit review queue.', user: req.session });
  }
});

module.exports = router;
