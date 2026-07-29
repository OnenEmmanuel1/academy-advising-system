const express = require('express');
const router = express.Router();
const db = require('../../config/db');
const { requireRole } = require('../../middleware/auth');
const { validatePrerequisites, validateCreditLoad, computeAcademicProgress } = require('../../engine/advsEngine');

// POST /api/enrollment/register (Student only)
router.post('/register', requireRole('student'), async (req, res) => {
  const studentId = req.session.studentId;
  const { course_ids } = req.body; // Array of course IDs

  if (!course_ids || !Array.isArray(course_ids) || course_ids.length === 0) {
    return res.status(400).json({ success: false, message: 'No courses selected for registration.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Fetch active, registration-open semester
    const [semesters] = await conn.execute(
      'SELECT id, academic_year, semester FROM semesters WHERE is_active = TRUE AND registration_open = TRUE LIMIT 1'
    );

    if (semesters.length === 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Semester course registration is currently closed.' });
    }
    const activeSemester = semesters[0];

    // 2. Fetch selected course details (specifically credits)
    const placeholders = course_ids.map(() => '?').join(',');
    const [courses] = await conn.execute(
      `SELECT id, code, title, credit_units FROM courses WHERE id IN (${placeholders})`,
      course_ids
    );

    if (courses.length !== course_ids.length) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'One or more selected courses do not exist.' });
    }

    // 3. Compute total proposed credit units
    const proposedCredits = courses.reduce((sum, c) => sum + c.credit_units, 0);

    // 4. Validate Credit Load Limits (using engine)
    const creditLoadCheck = await validateCreditLoad(proposedCredits);
    if (!creditLoadCheck.isValid) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: creditLoadCheck.reason });
    }

    // 5. Validate Prerequisites (using engine)
    const prereqCheck = await validatePrerequisites(studentId, course_ids);
    if (!prereqCheck.isValid) {
      await conn.rollback();
      
      // Structure a clear message about missing prerequisites
      const details = prereqCheck.unmetPrerequisites.map(item => {
        const missingCodes = item.missingPrereqs.map(p => p.code).join(', ');
        return `"${item.courseCode} - ${item.courseTitle}" requires missing prerequisite(s): ${missingCodes}`;
      }).join('; ');

      return res.status(400).json({
        success: false,
        message: 'Prerequisite validation failed: ' + details,
        unmet: prereqCheck.unmetPrerequisites
      });
    }

    // 6. Delete any existing enrollment records for this student in this semester to allow re-registration
    // (Ensure we don't wipe out graded courses if somehow registered already, but generally status is 'enrolled')
    const [existingGraded] = await conn.execute(
      'SELECT id FROM enrollments WHERE student_id = ? AND semester_id = ? AND grade IS NOT NULL',
      [studentId, activeSemester.id]
    );

    if (existingGraded.length > 0) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: 'Cannot modify registration. Some enrolled courses have already been graded.'
      });
    }

    await conn.execute(
      'DELETE FROM enrollments WHERE student_id = ? AND semester_id = ?',
      [studentId, activeSemester.id]
    );

    // 7. Insert new enrollment records (default status = 'enrolled')
    for (const courseId of course_ids) {
      await conn.execute(
        `INSERT INTO enrollments (student_id, course_id, semester_id, status)
         VALUES (?, ?, ?, 'enrolled')`,
        [studentId, courseId, activeSemester.id]
      );
    }

    await conn.commit();

    // 8. Recalculate academic profile post-enrollment (credits, cgpa, etc.)
    await computeAcademicProgress(studentId);

    res.json({
      success: true,
      message: 'Course registration completed successfully!',
      registeredCredits: proposedCredits,
      semester: `${activeSemester.academic_year} (${activeSemester.semester} semester)`
    });

  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to complete registration due to server error.' });
  } finally {
    conn.release();
  }
});

module.exports = router;
