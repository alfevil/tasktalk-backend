const router = require('express').Router();
const auth = require('../middleware/auth');
const pool = require('../db');

router.get('/me', auth, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, email, username, display_name, avatar_url, status, bio FROM users WHERE id=$1`,
    [req.user.id]
  );
  res.json(rows[0]);
});

router.patch('/me', auth, async (req, res) => {
  const { display_name, bio, avatar_url } = req.body;
  const fields = []; const vals = []; let i = 1;
  if (display_name !== undefined) { fields.push(`display_name=$${i++}`); vals.push(display_name); }
  if (bio !== undefined)          { fields.push(`bio=$${i++}`);          vals.push(bio); }
  if (avatar_url !== undefined)   { fields.push(`avatar_url=$${i++}`);   vals.push(avatar_url); }
  if (!fields.length) return res.status(400).json({ error: 'Nothing to update' });
  vals.push(req.user.id);
  const { rows } = await pool.query(
    `UPDATE users SET ${fields.join(',')} WHERE id=$${i} RETURNING id,email,username,display_name,avatar_url,status,bio`,
    vals
  );
  res.json(rows[0]);
});

router.get('/', auth, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, username, display_name, avatar_url, status, bio FROM users ORDER BY display_name`
  );
  res.json(rows);
});

router.get('/:id', auth, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, username, display_name, avatar_url, status, bio FROM users WHERE id=$1`,
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Not found' });
  res.json(rows[0]);
});

module.exports = router;
