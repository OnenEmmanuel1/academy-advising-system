const express = require('express');
const router = express.Router();

// GET /login
router.get('/login', (req, res) => {
  if (req.session && req.session.userId) {
    const role = req.session.role;
    if (role === 'student') return res.redirect('/student/dashboard');
    if (role === 'advisor') return res.redirect('/advisor/dashboard');
    if (role === 'admin') return res.redirect('/admin/dashboard');
  }
  
  // Render login page and check if there are flash messages
  const error = req.flash ? req.flash('error') : [];
  res.render('auth/login', { error: error.length > 0 ? error[0] : null });
});

// GET /logout
router.get('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      console.error('Logout error:', err);
    }
    res.redirect('/login');
  });
});

module.exports = router;
