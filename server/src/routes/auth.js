import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth, signUser, validateAuthenticatedUser } from '../auth.js';
import { asyncHandler, requireFields } from '../utils.js';

export const authRouter = Router();

const resetSuccessMessage = 'If an account exists for this email, password reset instructions have been sent.';
const resetTokenTtlMinutes = 60;

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
}

function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function resetUrlForRequest(req, token) {
  const origin = process.env.CLIENT_ORIGIN || req.get('origin') || 'http://127.0.0.1:5173';
  const resetUrl = new URL('/reset-password', origin);
  resetUrl.searchParams.set('token', token);
  return resetUrl.toString();
}

async function sendPasswordResetInstructions(email, resetUrl) {
  if (!process.env.PASSWORD_RESET_WEBHOOK_URL) return;

  const headers = { 'Content-Type': 'application/json' };
  if (process.env.PASSWORD_RESET_WEBHOOK_TOKEN) {
    headers.Authorization = `Bearer ${process.env.PASSWORD_RESET_WEBHOOK_TOKEN}`;
  }

  try {
    const response = await fetch(process.env.PASSWORD_RESET_WEBHOOK_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        to: email,
        subject: 'Reset your ReferralLink password',
        text: `Use this link to reset your ReferralLink password: ${resetUrl}\n\nThis link expires in ${resetTokenTtlMinutes} minutes.`,
        reset_url: resetUrl,
        expires_in_minutes: resetTokenTtlMinutes
      })
    });

    if (!response.ok) {
      console.error('Password reset email delivery failed.');
    }
  } catch {
    console.error('Password reset email delivery failed.');
  }
}

async function ensurePasswordResetTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      token_hash CHAR(64) NOT NULL UNIQUE,
      expires_at DATETIME NOT NULL,
      used_at DATETIME NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_password_reset_user (user_id),
      INDEX idx_password_reset_expires (expires_at),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
}

authRouter.post('/login', asyncHandler(async (req, res) => {
  requireFields(req.body, ['email', 'password']);

  const users = await query(
    `SELECT users.id, users.full_name, users.email, users.password_hash, users.role, users.organisation_id,
            organisations.name AS organisation_name,
            organisations.type AS organisation_type,
            organisations.email AS organisation_email,
            organisations.status AS organisation_status
     FROM users
     LEFT JOIN organisations ON users.organisation_id = organisations.id
     WHERE users.email = :email AND users.status = 'ACTIVE'`,
    { email: req.body.email }
  );

  if (!users.length) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }

  const user = users[0];
  const ok = await bcrypt.compare(req.body.password, user.password_hash);

  if (!ok) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }

  delete user.password_hash;
  const validation = await validateAuthenticatedUser(user);
  if (!validation.ok) {
    return res.status(validation.status).json({ message: validation.message });
  }

  res.json({
    token: signUser(validation.user),
    user: validation.user
  });
}));

authRouter.post('/forgot-password', asyncHandler(async (req, res) => {
  requireFields(req.body, ['email']);

  const email = String(req.body.email || '').trim().toLowerCase();
  if (!isValidEmail(email)) {
    return res.status(400).json({ message: 'Enter a valid email address.' });
  }

  await ensurePasswordResetTable();

  const users = await query(
    `SELECT id
     FROM users
     WHERE LOWER(email) = :email AND status = 'ACTIVE'
     LIMIT 1`,
    { email }
  );

  if (users.length) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashResetToken(token);
    const resetUrl = resetUrlForRequest(req, token);

    await query(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE user_id = :userId AND used_at IS NULL`,
      { userId: users[0].id }
    );

    await query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
      VALUES (:userId, :tokenHash, DATE_ADD(NOW(), INTERVAL ${resetTokenTtlMinutes} MINUTE))`,
      { userId: users[0].id, tokenHash }
    );

    await sendPasswordResetInstructions(email, resetUrl);
  }

  res.json({ message: resetSuccessMessage });
}));

authRouter.post('/reset-password', asyncHandler(async (req, res) => {
  requireFields(req.body, ['token', 'password']);

  const token = String(req.body.token || '').trim();
  const password = String(req.body.password || '');

  if (!password) {
    return res.status(400).json({ message: 'New password is required.' });
  }

  await ensurePasswordResetTable();

  const rows = await query(
    `SELECT prt.id, prt.user_id
     FROM password_reset_tokens prt
     JOIN users u ON u.id = prt.user_id
     WHERE prt.token_hash = :tokenHash
       AND prt.used_at IS NULL
       AND prt.expires_at > NOW()
       AND u.status = 'ACTIVE'
     LIMIT 1`,
    { tokenHash: hashResetToken(token) }
  );

  if (!rows.length) {
    return res.status(400).json({ message: 'This password reset link is invalid or has expired.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  await query(
    `UPDATE users
     SET password_hash = :passwordHash
     WHERE id = :userId`,
    { passwordHash, userId: rows[0].user_id }
  );

  await query(
    `UPDATE password_reset_tokens
     SET used_at = NOW()
     WHERE user_id = :userId AND used_at IS NULL`,
    { userId: rows[0].user_id }
  );

  res.json({ message: 'Your password has been updated. You can now sign in with the new password.' });
}));

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});
