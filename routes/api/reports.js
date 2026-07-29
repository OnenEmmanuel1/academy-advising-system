const express = require('express');
const router = express.Router();
const db = require('../../config/db');
const { requireRole } = require('../../middleware/auth');

// Helper to format rows as CSV string
function convertToCSV(data, headers) {
  const headerLine = headers.join(',');
  const rows = data.map(row => {
    return headers.map(header => {
      let cell = row[header] === null || row[header] === undefined ? '' : row[header];
      // Escape quotes and wrap in quotes if containing comma or quotes
      cell = cell.toString().replace(/"/g, '""');
      if (cell.includes(',') || cell.includes('"') || cell.includes('\n') || cell.includes('\r')) {
        return `"${cell}"`;
      }
      return cell;
    }).join(',');
  });
  return [headerLine, ...rows].join('\r\n');
}

// GET /api/reports/at-risk (Admin & Advisor only)
router.get('/at-risk', requireRole(['admin', 'advisor']), async (req, res) => {
  try {
    const [students] = await db.execute(`
      SELECT s.id, s.matric_number, s.level, s.cgpa, s.total_credits_earned, s.academic_standing,
             u.name AS student_name, u.email AS student_email,
             adv.name AS advisor_name
      FROM students s
      JOIN users u ON s.user_id = u.id
      LEFT JOIN users adv ON s.advisor_id = adv.id
      WHERE s.cgpa < 2.00 OR s.academic_standing = 'probation'
      ORDER BY s.cgpa ASC
    `);

    res.json({ success: true, reports: students });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to retrieve at-risk student report.' });
  }
});

// GET /api/reports/advising-volume (Admin & Advisor only)
router.get('/advising-volume', requireRole(['admin', 'advisor']), async (req, res) => {
  try {
    const [totalRequests] = await db.execute('SELECT COUNT(*) AS count FROM advising_records');
    const [pendingRequests] = await db.execute("SELECT COUNT(*) AS count FROM advising_records WHERE status = 'pending'");
    const [resolvedRequests] = await db.execute("SELECT COUNT(*) AS count FROM advising_records WHERE status = 'resolved'");
    
    const [volumeByAdvisor] = await db.execute(`
      SELECT adv.name AS advisor_name, COUNT(r.id) AS total_sessions,
             SUM(CASE WHEN r.status = 'resolved' THEN 1 ELSE 0 END) AS resolved_sessions
      FROM users adv
      LEFT JOIN advising_records r ON adv.id = r.advisor_id
      WHERE adv.role = 'advisor'
      GROUP BY adv.id
    `);

    res.json({
      success: true,
      stats: {
        total: totalRequests[0].count,
        pending: pendingRequests[0].count,
        resolved: resolvedRequests[0].count
      },
      advisorStats: volumeByAdvisor
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to retrieve advising volume report.' });
  }
});

// GET /api/reports/graduation-rates (Admin & Advisor only)
router.get('/graduation-rates', requireRole(['admin', 'advisor']), async (req, res) => {
  try {
    const [eligible] = await db.execute("SELECT COUNT(*) AS count FROM audits WHERE result = 'eligible'");
    const [deficient] = await db.execute("SELECT COUNT(*) AS count FROM audits WHERE result = 'deficient'");
    const [pending] = await db.execute("SELECT COUNT(*) AS count FROM audits WHERE result = 'pending_review'");

    res.json({
      success: true,
      stats: {
        eligible: eligible[0].count,
        deficient: deficient[0].count,
        pending: pending[0].count
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to retrieve graduation rates.' });
  }
});

// GET /api/reports/export/at-risk (CSV export)
router.get('/export/at-risk', requireRole(['admin', 'advisor']), async (req, res) => {
  try {
    const [students] = await db.execute(`
      SELECT u.name AS student_name, s.matric_number, s.level, s.cgpa, s.total_credits_earned, s.academic_standing,
             adv.name AS advisor_name
      FROM students s
      JOIN users u ON s.user_id = u.id
      LEFT JOIN users adv ON s.advisor_id = adv.id
      WHERE s.cgpa < 2.00 OR s.academic_standing = 'probation'
      ORDER BY s.cgpa ASC
    `);

    const headers = ['student_name', 'matric_number', 'level', 'cgpa', 'total_credits_earned', 'academic_standing', 'advisor_name'];
    const csvContent = convertToCSV(students, headers);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=at_risk_students.csv');
    res.status(200).send(csvContent);
  } catch (err) {
    console.error(err);
    res.status(500).send('Error generating CSV report.');
  }
});

// GET /api/reports/export/graduation (CSV export)
router.get('/export/graduation', requireRole(['admin', 'advisor']), async (req, res) => {
  try {
    const [audits] = await db.execute(`
      SELECT u.name AS student_name, s.matric_number, a.result, a.total_credits_earned, a.cgpa_at_audit,
             a.core_courses_completed, req_u.name AS requested_by, a.created_at
      FROM audits a
      JOIN students s ON a.student_id = s.id
      JOIN users u ON s.user_id = u.id
      JOIN users req_u ON a.requested_by = req_u.id
      ORDER BY a.created_at DESC
    `);

    const headers = ['student_name', 'matric_number', 'result', 'total_credits_earned', 'cgpa_at_audit', 'core_courses_completed', 'requested_by', 'created_at'];
    const csvContent = convertToCSV(audits, headers);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=graduation_audits.csv');
    res.status(200).send(csvContent);
  } catch (err) {
    console.error(err);
    res.status(500).send('Error generating CSV report.');
  }
});

module.exports = router;
