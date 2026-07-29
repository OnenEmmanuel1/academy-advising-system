const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const db = require('../../config/db');
const { requireRole } = require('../../middleware/auth');

// GET /api/users (Admin only)
router.get('/', requireRole('admin'), async (req, res) => {
  try {
    const [users] = await db.execute(`
      SELECT u.id, u.name, u.email, u.role, u.failed_login_attempts, u.locked_until, u.created_at,
             s.matric_number, s.level, s.cgpa, s.total_credits_earned, s.advisor_id, adv.name AS advisor_name
      FROM users u
      LEFT JOIN students s ON u.id = s.user_id
      LEFT JOIN users adv ON s.advisor_id = adv.id
      ORDER BY u.role, u.name
    `);

    res.json({ success: true, users });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to retrieve users.' });
  }
});

// POST /api/users (Admin only)
router.post('/', requireRole('admin'), async (req, res) => {
  const { name, email, password, role, matric_number, level, advisor_id, program } = req.body;

  if (!name || !email || !password || !role) {
    return res.status(400).json({ success: false, message: 'Missing core user fields.' });
  }

  if (role === 'student' && (!matric_number || !level)) {
    return res.status(400).json({ success: false, message: 'Student requires matric number and level.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Hash password
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Insert user
    const [userResult] = await conn.execute(
      `INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)`,
      [name.trim(), email.trim().toLowerCase(), passwordHash, role]
    );

    const newUserId = userResult.insertId;

    // If role is student, insert student record
    if (role === 'student') {
      await conn.execute(
        `INSERT INTO students (user_id, advisor_id, matric_number, program, level, cgpa, total_credits_earned, academic_standing)
         VALUES (?, ?, ?, ?, ?, 0.00, 0, 'good')`,
        [
          newUserId,
          advisor_id ? parseInt(advisor_id) : null,
          matric_number.trim().toUpperCase(),
          program ? program.trim() : 'B.Sc. Computer Science',
          parseInt(level)
        ]
      );
    }

    await conn.commit();
    res.status(201).json({ success: true, message: 'User created successfully.', userId: newUserId });

  } catch (err) {
    await conn.rollback();
    console.error(err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Email or Matric Number already exists.' });
    }
    res.status(500).json({ success: false, message: 'Failed to create user.' });
  } finally {
    conn.release();
  }
});

// PUT /api/users/:id (Admin only)
router.put('/:id', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  const { name, email, password, role, matric_number, level, advisor_id, program, reset_lockout } = req.body;

  if (!name || !email || !role) {
    return res.status(400).json({ success: false, message: 'Missing core user fields.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Get current user role
    const [currentUsers] = await conn.execute('SELECT role FROM users WHERE id = ?', [id]);
    if (currentUsers.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    const oldRole = currentUsers[0].role;

    // Build update query for users table
    let userQuery = 'UPDATE users SET name = ?, email = ?, role = ?';
    const params = [name.trim(), email.trim().toLowerCase(), role];

    if (password && password.trim() !== '') {
      const passwordHash = await bcrypt.hash(password, 10);
      userQuery += ', password_hash = ?';
      params.push(passwordHash);
    }

    if (reset_lockout === 'true' || reset_lockout === true) {
      userQuery += ', failed_login_attempts = 0, locked_until = NULL';
    }

    userQuery += ' WHERE id = ?';
    params.push(id);

    await conn.execute(userQuery, params);

    // If role changed FROM student TO something else, delete student profile
    if (oldRole === 'student' && role !== 'student') {
      await conn.execute('DELETE FROM students WHERE user_id = ?', [id]);
    }
    // If role changed TO student OR was already student, update/insert student details
    else if (role === 'student') {
      if (oldRole !== 'student') {
        // Create student profile
        await conn.execute(
          `INSERT INTO students (user_id, advisor_id, matric_number, program, level, cgpa, total_credits_earned, academic_standing)
           VALUES (?, ?, ?, ?, ?, 0.00, 0, 'good')`,
          [
            id,
            advisor_id ? parseInt(advisor_id) : null,
            matric_number ? matric_number.trim().toUpperCase() : 'TEMP_MATRIC_' + id,
            program ? program.trim() : 'B.Sc. Computer Science',
            level ? parseInt(level) : 100
          ]
        );
      } else {
        // Update existing student profile
        await conn.execute(
          `UPDATE students 
           SET advisor_id = ?, matric_number = ?, program = ?, level = ?
           WHERE user_id = ?`,
          [
            advisor_id ? parseInt(advisor_id) : null,
            matric_number.trim().toUpperCase(),
            program ? program.trim() : 'B.Sc. Computer Science',
            parseInt(level),
            id
          ]
        );
      }
    }

    await conn.commit();
    res.json({ success: true, message: 'User updated successfully.' });

  } catch (err) {
    await conn.rollback();
    console.error(err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Email or Matric Number already exists.' });
    }
    res.status(500).json({ success: false, message: 'Failed to update user.' });
  } finally {
    conn.release();
  }
});

// DELETE /api/users/:id (Admin only)
router.delete('/:id', requireRole('admin'), async (req, res) => {
  const { id } = req.params;

  if (parseInt(id) === req.session.userId) {
    return res.status(400).json({ success: false, message: 'You cannot delete your own admin account.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Check if user exists
    const [users] = await conn.execute('SELECT role FROM users WHERE id = ?', [id]);
    if (users.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    const role = users[0].role;

    if (role === 'student') {
      // Deleting user will cascade delete student table, but enrollments, etc. should also be safe.
      // Wait, foreign key is ON DELETE CASCADE for students -> user_id, enrollments -> student_id. So we are good.
      await conn.execute('DELETE FROM students WHERE user_id = ?', [id]);
    } else if (role === 'advisor') {
      // Null out student advisor_id
      await conn.execute('UPDATE students SET advisor_id = NULL WHERE advisor_id = ?', [id]);
    }

    await conn.execute('DELETE FROM users WHERE id = ?', [id]);

    await conn.commit();
    res.json({ success: true, message: 'User deleted successfully.' });

  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to delete user.' });
  } finally {
    conn.release();
  }
});

module.exports = router;
