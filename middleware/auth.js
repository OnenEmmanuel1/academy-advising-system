/**
 * Authentication and authorization middleware for AdvisePro.
 */

function requireLogin(req, res, next) {
  if (!req.session || !req.session.userId) {
    if (req.xhr || req.path.startsWith('/api/')) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Please login.' });
    }
    return res.redirect('/login');
  }
  next();
}

function requireRole(roles) {
  return (req, res, next) => {
    if (!req.session || !req.session.userId) {
      if (req.xhr || req.path.startsWith('/api/')) {
        return res.status(401).json({ success: false, message: 'Unauthorized. Please login.' });
      }
      return res.redirect('/login');
    }

    const userRole = req.session.role;
    const allowed = Array.isArray(roles) ? roles.includes(userRole) : roles === userRole;

    if (!allowed) {
      if (req.xhr || req.path.startsWith('/api/')) {
        return res.status(403).json({ success: false, message: 'Forbidden. Insufficient permissions.' });
      }
      return res.status(403).render('error', { 
        message: 'You do not have permission to access this page.',
        user: req.session.user || null
      });
    }
    next();
  };
}

module.exports = {
  requireLogin,
  requireRole
};
