const router = require('express').Router();
const auth = require('../middleware/auth');
const pool = require('../db');

// Get DM conversation
router.get('/:userId', auth, async (req, res) => {
  const { rows } = await pool.query(`
    SELECT dm.*, u.username, u.display_name, u.avatar_url
    FROM direct_messages dm
    JOIN users u ON u.id = dm.sender_id
    WHERE (dm.sender_id=$1 AND dm.receiver_id=$2)
       OR (dm.sender_id=$2 AND dm.receiver_id=$1)
    ORDER BY dm.created_at ASC LIMIT 100
  `, [req.user.id, req.params.userId]);
  // Mark as read
  await pool.query(`UPDATE direct_messages SET is_read=true WHERE receiver_id=$1 AND sender_id=$2`, [req.user.id, req.params.userId]);
  res.json(rows);
});

// Get unread counts
router.get('/unread/counts', auth, async (req, res) => {
  const { rows } = await pool.query(`
    SELECT sender_id, COUNT(*) as count
    FROM direct_messages WHERE receiver_id=$1 AND is_read=false
    GROUP BY sender_id
  `, [req.user.id]);
  res.json(rows);
});

module.exports = router;
