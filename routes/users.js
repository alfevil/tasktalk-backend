const router = require('express').Router();
const auth = require('../middleware/auth');
const pool = require('../db');

router.get('/me', auth, async (req, res) => {
  const { rows } = await pool.query(`SELECT id,email,username,display_name,avatar_url,status FROM users WHERE id=$1`, [req.user.id]);
  res.json(rows[0]);
});

router.get('/', auth, async (req, res) => {
  const { rows } = await pool.query(`SELECT id,username,display_name,avatar_url,status FROM users ORDER BY display_name`);
  res.json(rows);
});

module.exports = router;
