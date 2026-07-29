const express = require('express');
const router = express.Router();
const db = require('../../config/db');
const { requireRole, requireLogin } = require('../../middleware/auth');

// POST /api/advising/requests (Student only)
router.post('/requests', requireRole('student'), async (req, res) => {
  const studentId = req.session.studentId;
  const { topic, message, priority } = req.body;

  if (!topic || !message) {
    return res.status(400).json({ success: false, message: 'Please provide a topic and message.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Fetch assigned advisor ID
    const [students] = await conn.execute(
      'SELECT advisor_id FROM students WHERE id = ?',
      [studentId]
    );

    if (students.length === 0 || !students[0].advisor_id) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'You do not have an assigned advisor yet. Please contact administration.' });
    }
    const advisorId = students[0].advisor_id;

    // Create advising record
    const [result] = await conn.execute(
      `INSERT INTO advising_records (student_id, advisor_id, request_topic, priority, status)
       VALUES (?, ?, ?, ?, 'pending')`,
      [studentId, advisorId, topic.trim(), priority || 'normal']
    );
    
    const recordId = result.insertId;

    // Insert first message
    await conn.execute(
      `INSERT INTO advising_messages (record_id, sender_id, sender_role, message)
       VALUES (?, ?, 'student', ?)`,
      [recordId, req.session.userId, message.trim()]
    );

    await conn.commit();
    res.status(201).json({ success: true, message: 'Advising request submitted successfully.', recordId });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to submit advising request.' });
  } finally {
    conn.release();
  }
});

// POST /api/advising/records/:id/messages (Both student & advisor)
router.post('/records/:id/messages', requireLogin, async (req, res) => {
  const recordId = req.params.id;
  const { message } = req.body;
  const userId = req.session.userId;
  const role = req.session.role;

  if (!message || message.trim() === '') {
    return res.status(400).json({ success: false, message: 'Message content cannot be empty.' });
  }

  try {
    // Verify permissions: check if advising record belongs to this student or advisor
    const [records] = await db.execute(
      `SELECT r.*, s.user_id AS student_user_id 
       FROM advising_records r
       JOIN students s ON r.student_id = s.id
       WHERE r.id = ?`,
      [recordId]
    );

    if (records.length === 0) {
      return res.status(404).json({ success: false, message: 'Advising session not found.' });
    }

    const record = records[0];
    const isStudentOwner = role === 'student' && record.student_user_id === userId;
    const isAdvisorOwner = role === 'advisor' && record.advisor_id === userId;

    if (!isStudentOwner && !isAdvisorOwner && role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied to this advising session.' });
    }

    // Insert message
    const senderRole = role === 'advisor' ? 'advisor' : 'student';
    await db.execute(
      `INSERT INTO advising_messages (record_id, sender_id, sender_role, message)
       VALUES (?, ?, ?, ?)`,
      [recordId, userId, senderRole, message.trim()]
    );

    // If status is pending and advisor replies, update status to in_progress
    if (record.status === 'pending' && role === 'advisor') {
      await db.execute(
        `UPDATE advising_records SET status = 'in_progress' WHERE id = ?`,
        [recordId]
      );
    }

    res.json({ success: true, message: 'Message sent successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to send message.' });
  }
});

// PUT /api/advising/records/:id/resolve (Advisor only)
router.put('/records/:id/resolve', requireRole('advisor'), async (req, res) => {
  const recordId = req.params.id;
  const { follow_up_action, follow_up_notes } = req.body;
  const advisorId = req.session.userId;

  try {
    // Verify ownership
    const [records] = await db.execute(
      'SELECT id, student_id FROM advising_records WHERE id = ? AND advisor_id = ?',
      [recordId, advisorId]
    );

    if (records.length === 0) {
      return res.status(403).json({ success: false, message: 'Unauthorized or advising session not found.' });
    }

    const record = records[0];

    // Update advising record
    await db.execute(
      `UPDATE advising_records 
       SET status = 'resolved', follow_up_action = ?, follow_up_notes = ?, resolved_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [follow_up_action ? follow_up_action.trim() : null, follow_up_notes ? follow_up_notes.trim() : null, recordId]
    );

    // If there is a follow up action, write an advisor note to the student's profile for institutional memory
    if (follow_up_action) {
      let noteType = 'general';
      if (follow_up_action.toLowerCase().includes('petition')) noteType = 'petition';
      else if (follow_up_action.toLowerCase().includes('substitution')) noteType = 'substitution';
      else if (follow_up_action.toLowerCase().includes('warning')) noteType = 'warning';

      await db.execute(
        `INSERT INTO advisor_notes (student_id, advisor_id, note_type, content)
         VALUES (?, ?, ?, ?)`,
        [
          record.student_id,
          advisorId,
          noteType,
          `Auto-logged from advising session #${recordId}: Action - ${follow_up_action}. Notes: ${follow_up_notes || 'None'}`
        ]
      );
    }

    res.json({ success: true, message: 'Advising session marked as resolved.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to resolve advising session.' });
  }
});

// POST /api/advising/notes (Advisor only)
router.post('/notes', requireRole('advisor'), async (req, res) => {
  const { student_id, note_type, content } = req.body;
  const advisorId = req.session.userId;

  if (!student_id || !note_type || !content) {
    return res.status(400).json({ success: false, message: 'Missing student_id, note_type, or content.' });
  }

  try {
    await db.execute(
      `INSERT INTO advisor_notes (student_id, advisor_id, note_type, content)
       VALUES (?, ?, ?, ?)`,
      [parseInt(student_id), advisorId, note_type, content.trim()]
    );
    res.status(201).json({ success: true, message: 'Advisor note added successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to save advisor note.' });
  }
});

// GET /api/advising/records/:id/messages (Both student & advisor)
router.get('/records/:id/messages', requireLogin, async (req, res) => {
  const recordId = req.params.id;
  const userId = req.session.userId;
  const role = req.session.role;

  try {
    // Auth Check
    const [records] = await db.execute(
      `SELECT r.*, s.user_id AS student_user_id 
       FROM advising_records r
       JOIN students s ON r.student_id = s.id
       WHERE r.id = ?`,
      [recordId]
    );

    if (records.length === 0) {
      return res.status(404).json({ success: false, message: 'Session not found.' });
    }

    const record = records[0];
    const isStudentOwner = role === 'student' && record.student_user_id === userId;
    const isAdvisorOwner = role === 'advisor' && record.advisor_id === userId;

    if (!isStudentOwner && !isAdvisorOwner && role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    // Retrieve messages
    const [messages] = await db.execute(
      `SELECT m.*, u.name AS sender_name 
       FROM advising_messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.record_id = ?
       ORDER BY m.created_at ASC`,
      [recordId]
    );

    res.json({ success: true, record, messages });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to retrieve messages.' });
  }
});

module.exports = router;
