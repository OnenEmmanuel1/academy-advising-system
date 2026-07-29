const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const db = require('../../config/db');
const { checkLockout, handleFailedAttempt, resetAttempts } = require('../../middleware/lockout');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Please provide email and password.' });
  }

  try {
    // 1. Check if locked out
    const lockout = await checkLockout(email);
    if (lockout.isLocked) {
      return res.status(423).json({
        success: false,
        message: `Account is temporarily locked. Please try again in ${lockout.remainingMinutes} minutes.`
      });
    }

    // 2. Fetch user
    const [rows] = await db.execute(
      'SELECT id, name, email, password_hash, role FROM users WHERE email = ?',
      [email]
    );

    if (rows.length === 0) {
      // Don't leak details but increment failed attempts if user exists or simulate
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    const user = rows[0];

    // 3. Verify password
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      const result = await handleFailedAttempt(email);
      if (result && result.locked) {
        return res.status(423).json({
          success: false,
          message: `Account is now locked for ${result.durationMinutes} minutes due to ${result.limit} failed attempts.`
        });
      }
      return res.status(401).json({
        success: false,
        message: `Invalid credentials. ${result ? result.remainingAttempts : 0} attempts remaining.`
      });
    }

    // 4. Login success: reset attempts, establish session
    await resetAttempts(email);

    // Fetch corresponding student ID or advisor details if relevant
    let studentId = null;
    if (user.role === 'student') {
      const [studentRows] = await db.execute('SELECT id FROM students WHERE user_id = ?', [user.id]);
      if (studentRows.length > 0) {
        studentId = studentRows[0].id;
      }
    }

    req.session.userId = user.id;
    req.session.role = user.role;
    req.session.name = user.name;
    req.session.email = user.email;
    req.session.studentId = studentId;

    let redirectUrl = '/';
    if (user.role === 'student') redirectUrl = '/student/dashboard';
    else if (user.role === 'advisor') redirectUrl = '/advisor/dashboard';
    else if (user.role === 'admin') redirectUrl = '/admin/dashboard';

    return res.json({
      success: true,
      message: 'Login successful.',
      role: user.role,
      redirectUrl
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Internal server error occurred.' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      console.error(err);
      return res.status(500).json({ success: false, message: 'Could not log out.' });
    }
    res.json({ success: true, message: 'Logged out successfully.' });
  });
});

module.exports = router;
