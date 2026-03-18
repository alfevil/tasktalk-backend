const router = require('express').Router();
const auth = require('../middleware/auth');
const pool = require('../db');

// Отправить запрос в друзья
router.post('/request/:userId', auth, async (req, res) => {
  const { userId } = req.params;
  if (userId === req.user.id) return res.status(400).json({ error: 'Cannot add yourself' });
  try {
    const { rows } = await pool.query(
      `INSERT INTO friendships (requester_id, addressee_id)
       VALUES ($1, $2)
       ON CONFLICT (requester_id, addressee_id) DO NOTHING
       RETURNING *`,
      [req.user.id, userId]
    );
    if (!rows[0]) return res.status(409).json({ error: 'Request already sent' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Принять / отклонить запрос
router.patch('/:id', auth, async (req, res) => {
  const { status } = req.body; // accepted | declined
  try {
    const { rows } = await pool.query(
      `UPDATE friendships SET status=$1, updated_at=NOW()
       WHERE id=$2 AND addressee_id=$3
       RETURNING *`,
      [status, req.params.id, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Удалить из друзей / отменить запрос
router.delete('/:userId', auth, async (req, res) => {
  await pool.query(
    `DELETE FROM friendships
     WHERE (requester_id=$1 AND addressee_id=$2)
        OR (requester_id=$2 AND addressee_id=$1)`,
    [req.user.id, req.params.userId]
  );
  res.json({ ok: true });
});

// Список друзей текущего юзера (accepted)
router.get('/', auth, async (req, res) => {
  const { rows } = await pool.query(`
    SELECT u.id, u.username, u.display_name, u.avatar_url, u.status, u.bio,
           f.id as friendship_id, f.status as friendship_status,
           f.requester_id
    FROM friendships f
    JOIN users u ON u.id = CASE
      WHEN f.requester_id = $1 THEN f.addressee_id
      ELSE f.requester_id
    END
    WHERE (f.requester_id=$1 OR f.addressee_id=$1)
      AND f.status='accepted'
    ORDER BY u.display_name
  `, [req.user.id]);
  res.json(rows);
});

// Входящие запросы
router.get('/pending', auth, async (req, res) => {
  const { rows } = await pool.query(`
    SELECT f.id, f.created_at, f.requester_id,
           u.username, u.display_name, u.avatar_url, u.status
    FROM friendships f
    JOIN users u ON u.id = f.requester_id
    WHERE f.addressee_id=$1 AND f.status='pending'
    ORDER BY f.created_at DESC
  `, [req.user.id]);
  res.json(rows);
});

// Статус дружбы с конкретным юзером
router.get('/status/:userId', auth, async (req, res) => {
  const { rows } = await pool.query(`
    SELECT * FROM friendships
    WHERE (requester_id=$1 AND addressee_id=$2)
       OR (requester_id=$2 AND addressee_id=$1)
    LIMIT 1
  `, [req.user.id, req.params.userId]);
  res.json(rows[0] || null);
});

module.exports = router;
