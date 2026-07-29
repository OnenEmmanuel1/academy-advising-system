const express = require('express');
const router = express.Router();
const db = require('../../config/db');
const { requireRole } = require('../../middleware/auth');

// Helper to update prerequisite relationships for a course
async function updatePrerequisites(courseId, prerequisiteIds) {
  // First, clear existing prerequisites for this course
  await db.execute('DELETE FROM course_prerequisites WHERE course_id = ?', [courseId]);
  
  if (!prerequisiteIds || !Array.isArray(prerequisiteIds) || prerequisiteIds.length === 0) {
    return;
  }

  // Insert new prerequisites
  const values = prerequisiteIds.map(prereqId => `(${courseId}, ${parseInt(prereqId)})`).join(',');
  await db.execute(`INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES ${values}`);
}

// GET /api/courses
router.get('/', async (req, res) => {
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
    
    // Parse prerequisites into array format
    const formatted = courses.map(c => ({
      ...c,
      is_core: !!c.is_core,
      prerequisites: c.prerequisites_list ? c.prerequisites_list.split(', ') : [],
      prerequisite_ids: c.prerequisite_ids ? c.prerequisite_ids.split(',').map(Number) : []
    }));

    res.json({ success: true, courses: formatted });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to retrieve courses.' });
  }
});

// POST /api/courses (Admin only)
router.post('/', requireRole('admin'), async (req, res) => {
  const { code, title, credit_units, level, semester, is_core, description, prerequisite_ids } = req.body;

  if (!code || !title || !credit_units || !level || !semester) {
    return res.status(400).json({ success: false, message: 'Missing required course fields.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.execute(
      `INSERT INTO courses (code, title, credit_units, level, semester, is_core, description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        code.trim().toUpperCase(),
        title.trim(),
        parseInt(credit_units),
        parseInt(level),
        semester,
        is_core === 'true' || is_core === true || is_core === 1 ? 1 : 0,
        description || null
      ]
    );

    const newCourseId = result.insertId;

    // Prerequisite handling
    if (prerequisite_ids && Array.isArray(prerequisite_ids) && prerequisite_ids.length > 0) {
      const values = prerequisite_ids.map(prereqId => `(${newCourseId}, ${parseInt(prereqId)})`).join(',');
      await conn.execute(`INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES ${values}`);
    }

    await conn.commit();
    res.status(201).json({ success: true, message: 'Course created successfully.', courseId: newCourseId });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: `Course code '${code}' already exists.` });
    }
    res.status(500).json({ success: false, message: 'Failed to create course.' });
  } finally {
    conn.release();
  }
});

// PUT /api/courses/:id (Admin only)
router.put('/:id', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  const { code, title, credit_units, level, semester, is_core, description, prerequisite_ids } = req.body;

  if (!code || !title || !credit_units || !level || !semester) {
    return res.status(400).json({ success: false, message: 'Missing required course fields.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Check if course exists
    const [rows] = await conn.execute('SELECT id FROM courses WHERE id = ?', [id]);
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Course not found.' });
    }

    await conn.execute(
      `UPDATE courses 
       SET code = ?, title = ?, credit_units = ?, level = ?, semester = ?, is_core = ?, description = ? 
       WHERE id = ?`,
      [
        code.trim().toUpperCase(),
        title.trim(),
        parseInt(credit_units),
        parseInt(level),
        semester,
        is_core === 'true' || is_core === true || is_core === 1 ? 1 : 0,
        description || null,
        id
      ]
    );

    // Update prerequisites
    await conn.execute('DELETE FROM course_prerequisites WHERE course_id = ?', [id]);
    if (prerequisite_ids && Array.isArray(prerequisite_ids) && prerequisite_ids.length > 0) {
      const values = prerequisite_ids.map(prereqId => `(${id}, ${parseInt(prereqId)})`).join(',');
      await conn.execute(`INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES ${values}`);
    }

    await conn.commit();
    res.json({ success: true, message: 'Course updated successfully.' });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: `Course code '${code}' already exists.` });
    }
    res.status(500).json({ success: false, message: 'Failed to update course.' });
  } finally {
    conn.release();
  }
});

// DELETE /api/courses/:id (Admin only)
router.delete('/:id', requireRole('admin'), async (req, res) => {
  const { id } = req.params;

  try {
    // Check if course is a prerequisite for another course
    const [checks] = await db.execute(
      'SELECT c.code FROM course_prerequisites cp JOIN courses c ON cp.course_id = c.id WHERE cp.prerequisite_course_id = ?',
      [id]
    );

    if (checks.length > 0) {
      const codes = checks.map(c => c.code).join(', ');
      return res.status(400).json({
        success: false,
        message: `Cannot delete this course because it is a prerequisite for: ${codes}`
      });
    }

    // Check if anyone has enrolled in it
    const [enrollCheck] = await db.execute('SELECT id FROM enrollments WHERE course_id = ?', [id]);
    if (enrollCheck.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete this course because students have active or past enrollments in it.'
      });
    }

    // Delete course prerequisites
    await db.execute('DELETE FROM course_prerequisites WHERE course_id = ? OR prerequisite_course_id = ?', [id, id]);
    
    // Delete course
    const [result] = await db.execute('DELETE FROM courses WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Course not found.' });
    }

    res.json({ success: true, message: 'Course deleted successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to delete course.' });
  }
});

module.exports = router;
