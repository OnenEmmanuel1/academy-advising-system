const express = require('express');
const router = express.Router();
const db = require('../../config/db');
const { requireLogin, requireRole } = require('../../middleware/auth');
const { evaluateGraduationAudit } = require('../../engine/advsEngine');

// POST /api/audit/trigger (Student or Advisor)
router.post('/trigger', requireLogin, async (req, res) => {
  const userId = req.session.userId;
  const role = req.session.role;
  let targetStudentId = req.body.student_id;

  // If student, override student_id parameter to their own student ID
  if (role === 'student') {
    targetStudentId = req.session.studentId;
  }

  if (!targetStudentId) {
    return res.status(400).json({ success: false, message: 'Please specify a student ID.' });
  }

  try {
    // 1. Fetch student info
    const [students] = await db.execute(
      `SELECT s.*, u.name, u.email FROM students s JOIN users u ON s.user_id = u.id WHERE s.id = ?`,
      [targetStudentId]
    );

    if (students.length === 0) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }
    const student = students[0];

    // If advisor, check if assigned or admin
    if (role === 'advisor' && student.advisor_id !== userId) {
      // Allow audit only if assigned or admin
      return res.status(403).json({ success: false, message: 'You are not assigned to this student.' });
    }

    // 2. Evaluate audit conditions server-side (using engine)
    const auditResults = await evaluateGraduationAudit(targetStudentId);

    const resultStatus = auditResults.isEligible ? 'pending_review' : 'deficient'; // if eligible, waiting for advisor approval

    // 3. Save outcome to audits table
    const [result] = await db.execute(
      `INSERT INTO audits (student_id, requested_by, result, total_credits_earned, credits_required, 
                           cgpa_at_audit, cgpa_required, core_courses_completed, deficiency_details, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        targetStudentId,
        userId,
        resultStatus,
        auditResults.totalCredits,
        auditResults.requiredCredits,
        auditResults.cgpa,
        auditResults.requiredCgpa,
        auditResults.coreCoursesCompleted ? 1 : 0,
        JSON.stringify(auditResults.deficiencyDetails),
        role === 'advisor' ? 'Audit evaluated by advisor.' : 'Audit initiated by student.'
      ]
    );

    res.json({
      success: true,
      message: auditResults.isEligible 
        ? 'Graduation audit completed! Student is eligible. Sent to advisor for review/approval.'
        : 'Graduation audit completed! Student has deficiencies.',
      auditId: result.insertId,
      details: auditResults
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to run graduation audit.' });
  }
});

// POST /api/audit/:id/approve (Advisor only)
router.post('/:id/approve', requireRole('advisor'), async (req, res) => {
  const auditId = req.params.id;
  const advisorId = req.session.userId;
  const { notes } = req.body;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Fetch audit details
    const [audits] = await conn.execute(
      `SELECT a.*, s.advisor_id FROM audits a JOIN students s ON a.student_id = s.id WHERE a.id = ?`,
      [auditId]
    );

    if (audits.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Audit report not found.' });
    }

    const audit = audits[0];

    // Check advisor assignment
    if (audit.advisor_id !== advisorId) {
      await conn.rollback();
      return res.status(403).json({ success: false, message: 'You are not assigned to this student.' });
    }

    if (audit.result !== 'pending_review') {
      await conn.rollback();
      return res.status(400).json({ 
        success: false, 
        message: `This audit has already been processed (Current status: ${audit.result}).` 
      });
    }

    // 2. Update audit status to 'eligible' (since advisor approved it)
    await conn.execute(
      `UPDATE audits 
       SET result = 'eligible', approved_by_advisor = ?, approved_at = CURRENT_TIMESTAMP, 
           submitted_to_department = TRUE, notes = ?
       WHERE id = ?`,
      [advisorId, notes ? notes.trim() : 'Approved by advisor.', auditId]
    );

    // 3. Log a graduation clearance note in advisor notes
    await conn.execute(
      `INSERT INTO advisor_notes (student_id, advisor_id, note_type, content)
       VALUES (?, ?, 'commendation', ?)`,
      [
        audit.student_id,
        advisorId,
        `Graduation clearance approved by advisor. Status: Eligible for graduation.`
      ]
    );

    await conn.commit();
    res.json({ success: true, message: 'Graduation audit approved and submitted to department.' });

  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to approve graduation audit.' });
  } finally {
    conn.release();
  }
});

module.exports = router;
