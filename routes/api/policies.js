const express = require('express');
const router = express.Router();
const db = require('../../config/db');
const { requireRole } = require('../../middleware/auth');

// GET /api/policies
router.get('/', requireRole('admin'), async (req, res) => {
  try {
    const [policies] = await db.execute('SELECT * FROM academic_policies');
    res.json({ success: true, policies });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to retrieve academic policies.' });
  }
});

// POST /api/policies/update
router.post('/update', requireRole('admin'), async (req, res) => {
  const { policies } = req.body; // Key-value object of policies to update: { POLICY_KEY: value }

  if (!policies || typeof policies !== 'object') {
    return res.status(400).json({ success: false, message: 'Invalid policies payload format.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    for (const [key, value] of Object.entries(policies)) {
      await conn.execute(
        'UPDATE academic_policies SET policy_value = ? WHERE policy_key = ?',
        [value.toString().trim(), key]
      );
    }

    await conn.commit();
    res.json({ success: true, message: 'Academic policies updated successfully.' });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to update academic policies.' });
  } finally {
    conn.release();
  }
});

module.exports = router;
