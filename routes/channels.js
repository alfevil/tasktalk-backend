const router = require('express').Router();
const auth = require('../middleware/auth');
const pool = require('../db');

// Get all channels user is member of
router.get('/', auth, async (req, res) => {
  const { rows } = await pool.query(`
    SELECT c.*, cm.role,
      (SELECT COUNT(*) FROM messages m WHERE m.channel_id = c.id) as message_count,
      (SELECT COUNT(*) FROM tasks t WHERE t.channel_id = c.id AND t.status != 'done') as open_tasks
    FROM channels c
    JOIN channel_members cm ON cm.channel_id = c.id
    WHERE cm.user_id = $1
    ORDER BY c.created_at ASC
  `, [req.user.id]);
  res.json(rows);
});

// Get all public channels
router.get('/all', auth, async (req, res) => {
  const { rows } = await pool.query(`
    SELECT c.*,
      (SELECT COUNT(*) FROM channel_members cm2 WHERE cm2.channel_id = c.id) as member_count
    FROM channels c WHERE c.is_private = false ORDER BY c.name
  `);
  res.json(rows);
});

// Create channel
router.post('/', auth, async (req, res) => {
  const { name, description, is_private } = req.body;
  try {
    const { rows } = await pool.query(
      `INSERT INTO channels (name, description, created_by, is_private) VALUES ($1,$2,$3,$4) RETURNING *`,
      [name, description, req.user.id, is_private || false]
    );
    const ch = rows[0];
    await pool.query(`INSERT INTO channel_members (channel_id, user_id, role) VALUES ($1,$2,'admin')`, [ch.id, req.user.id]);
    res.json(ch);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Join channel
router.post('/:id/join', auth, async (req, res) => {
  await pool.query(
    `INSERT INTO channel_members (channel_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
    [req.params.id, req.user.id]
  );
  res.json({ ok: true });
});

// Get channel members
router.get('/:id/members', auth, async (req, res) => {
  const { rows } = await pool.query(`
    SELECT u.id, u.username, u.display_name, u.avatar_url, u.status, cm.role
    FROM users u JOIN channel_members cm ON cm.user_id = u.id
    WHERE cm.channel_id = $1
  `, [req.params.id]);
  res.json(rows);
});

module.exports = router;
