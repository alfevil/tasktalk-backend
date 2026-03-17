const router = require('express').Router();
const auth = require('../middleware/auth');
const pool = require('../db');

// Get messages for a channel
router.get('/channel/:channelId', auth, async (req, res) => {
  const limit = parseInt(req.query.limit) || 50;
  const before = req.query.before;
  let q = `
    SELECT m.*, u.username, u.display_name, u.avatar_url,
      t.id as task_id, t.title as task_title, t.status as task_status, t.priority as task_priority
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    LEFT JOIN tasks t ON t.message_id = m.id
    WHERE m.channel_id = $1
  `;
  const params = [req.params.channelId];
  if (before) { q += ` AND m.created_at < $2`; params.push(before); }
  q += ` ORDER BY m.created_at DESC LIMIT $${params.length + 1}`;
  params.push(limit);
  const { rows } = await pool.query(q, params);
  res.json(rows.reverse());
});

// Post message (REST fallback — main path is Socket.io)
router.post('/channel/:channelId', auth, async (req, res) => {
  const { content, reply_to } = req.body;
  const { rows } = await pool.query(
    `INSERT INTO messages (channel_id, sender_id, content, reply_to) VALUES ($1,$2,$3,$4) RETURNING *`,
    [req.params.channelId, req.user.id, content, reply_to || null]
  );
  res.json(rows[0]);
});

module.exports = router;
