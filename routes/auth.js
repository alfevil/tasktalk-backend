const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');

router.post('/register', async (req, res) => {
  const { email, username, display_name, password } = req.body;
  if (!email || !username || !password) return res.status(400).json({ error: 'Missing fields' });
  try {
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(
      `INSERT INTO users (email, username, display_name, password_hash)
       VALUES ($1, $2, $3, $4) RETURNING id, email, username, display_name, avatar_url, status`,
      [email, username, display_name || username, hash]
    );
    const user = rows[0];
    // Auto-join default channels
    const channels = await pool.query(`SELECT id FROM channels WHERE name IN ('general') LIMIT 1`);
    for (const ch of channels.rows) {
      await pool.query(
        `INSERT INTO channel_members (channel_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
        [ch.id, user.id]
      );
    }
    const token = jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({ user, token });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Email or username already taken' });
    res.status(500).json({ error: e.message });
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE email=$1', [email]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash)))
      return res.status(401).json({ error: 'Invalid credentials' });
    await pool.query(`UPDATE users SET status='online' WHERE id=$1`, [user.id]);
    const token = jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET, { expiresIn: '7d' });
    const { password_hash, ...safe } = user;
    res.json({ user: { ...safe, status: 'online' }, token });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/logout', require('../middleware/auth'), async (req, res) => {
  await pool.query(`UPDATE users SET status='offline' WHERE id=$1`, [req.user.id]);
  res.json({ ok: true });
});

module.exports = router;
