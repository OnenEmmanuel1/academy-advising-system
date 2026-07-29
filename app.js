const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Setup Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Express Session
app.use(session({
  secret: process.env.SESSION_SECRET || 'advisepro_super_secret_session_key',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: parseInt(process.env.SESSION_MAX_AGE || '86400000'), // default 1 day
    secure: false // Set to true if deploying over HTTPS
  }
}));

app.use(flash());

// View Engine (EJS)
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

// Expose session variables to templates
app.use((req, res, next) => {
  res.locals.user = req.session || null;
  next();
});

// Static Assets
app.use(express.static(path.join(__dirname, 'public')));

// ---------------- PAGE RENDERING ROUTES ----------------
const authPageRoutes = require('./routes/pages/auth');
const studentPageRoutes = require('./routes/pages/student');
const advisorPageRoutes = require('./routes/pages/advisor');
const adminPageRoutes = require('./routes/pages/admin');

app.use('/', authPageRoutes);
app.use('/student', studentPageRoutes);
app.use('/advisor', advisorPageRoutes);
app.use('/admin', adminPageRoutes);

// Root redirection
app.get('/', (req, res) => {
  if (req.session && req.session.role) {
    if (req.session.role === 'student') return res.redirect('/student/dashboard');
    if (req.session.role === 'advisor') return res.redirect('/advisor/dashboard');
    if (req.session.role === 'admin') return res.redirect('/admin/dashboard');
  }
  res.redirect('/login');
});

// ---------------- JSON API ROUTES ----------------
const authApiRoutes = require('./routes/api/auth');
const coursesApiRoutes = require('./routes/api/courses');
const enrollmentApiRoutes = require('./routes/api/enrollment');
const advisingApiRoutes = require('./routes/api/advising');
const auditApiRoutes = require('./routes/api/audit');
const reportsApiRoutes = require('./routes/api/reports');
const usersApiRoutes = require('./routes/api/users');
const policiesApiRoutes = require('./routes/api/policies');

app.use('/api/auth', authApiRoutes);
app.use('/api/courses', coursesApiRoutes);
app.use('/api/enrollment', enrollmentApiRoutes);
app.use('/api/advising', advisingApiRoutes);
app.use('/api/audit', auditApiRoutes);
app.use('/api/reports', reportsApiRoutes);
app.use('/api/users', usersApiRoutes);
app.use('/api/policies', policiesApiRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  
  if (req.xhr || req.path.startsWith('/api/')) {
    return res.status(500).json({ success: false, message: 'Internal server error occurred.' });
  }
  
  res.status(500).render('error', { 
    message: 'An unexpected database or application error occurred.',
    user: req.session || null
  });
});

// 404 Route Handler
app.use((req, res) => {
  if (req.xhr || req.path.startsWith('/api/')) {
    return res.status(404).json({ success: false, message: 'Resource not found.' });
  }
  res.status(404).render('error', {
    message: 'The page you requested could not be found.',
    user: req.session || null
  });
});

// Start Server
app.listen(PORT, () => {
  console.log(`================================================`);
  console.log(` AdvisePro System running at http://localhost:${PORT}`);
  console.log(` Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`================================================`);
});

module.exports = app;
