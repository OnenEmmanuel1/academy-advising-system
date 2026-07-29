const db = require('../config/db');

/**
 * Checks if a user is currently locked out of their account.
 * Returns { isLocked: boolean, remainingMinutes: number }
 */
async function checkLockout(email) {
  const [rows] = await db.execute(
    'SELECT failed_login_attempts, locked_until FROM users WHERE email = ?',
    [email]
  );

  if (rows.length === 0) {
    return { isLocked: false };
  }

  const user = rows[0];
  if (user.locked_until) {
    const lockTime = new Date(user.locked_until);
    const now = new Date();

    if (lockTime > now) {
      const diffMs = lockTime - now;
      const remainingMinutes = Math.ceil(diffMs / 60000);
      return { isLocked: true, remainingMinutes };
    } else {
      // Lock has expired, reset attempts in DB
      await db.execute(
        'UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE email = ?',
        [email]
      );
    }
  }

  return { isLocked: false };
}

/**
 * Records a failed login attempt and locks the account if threshold is reached.
 */
async function handleFailedAttempt(email) {
  // Fetch threshold and duration from academic policies, falling back to process.env
  const [policyRows] = await db.execute(
    `SELECT policy_key, policy_value FROM academic_policies 
     WHERE policy_key IN ('LOGIN_LOCKOUT_ATTEMPTS', 'LOGIN_LOCKOUT_DURATION_MINUTES')`
  );

  let limit = parseInt(process.env.LOGIN_LOCKOUT_ATTEMPTS || '5');
  let durationMinutes = parseInt(process.env.LOGIN_LOCKOUT_DURATION_MINUTES || '15');

  for (const row of policyRows) {
    if (row.policy_key === 'LOGIN_LOCKOUT_ATTEMPTS') {
      limit = parseInt(row.policy_value);
    }
    if (row.policy_key === 'LOGIN_LOCKOUT_DURATION_MINUTES') {
      durationMinutes = parseInt(row.policy_value);
    }
  }

  const [rows] = await db.execute(
    'SELECT id, failed_login_attempts FROM users WHERE email = ?',
    [email]
  );

  if (rows.length === 0) return;

  const user = rows[0];
  const newAttempts = user.failed_login_attempts + 1;

  if (newAttempts >= limit) {
    const lockUntil = new Date();
    lockUntil.setMinutes(lockUntil.getMinutes() + durationMinutes);

    await db.execute(
      'UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE email = ?',
      [newAttempts, lockUntil, email]
    );
    return { locked: true, limit, durationMinutes };
  } else {
    await db.execute(
      'UPDATE users SET failed_login_attempts = ? WHERE email = ?',
      [newAttempts, email]
    );
    return { locked: false, remainingAttempts: limit - newAttempts };
  }
}

/**
 * Resets failed login attempts. Called upon successful login.
 */
async function resetAttempts(email) {
  await db.execute(
    'UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE email = ?',
    [email]
  );
}

module.exports = {
  checkLockout,
  handleFailedAttempt,
  resetAttempts
};
