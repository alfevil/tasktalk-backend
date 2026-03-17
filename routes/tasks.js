const router = require('express').Router();
const auth = require('../middleware/auth');
const pool = require('../db');

// Get tasks for channel
router.get('/channel/:channelId', auth, async (req, res) => {
  const { rows } = await pool.query(`
    SELECT t.*,
      uc.username as created_by_username, uc.display_name as created_by_name, uc.avatar_url as created_by_avatar,
      ua.username as assigned_username, ua.display_name as assigned_name, ua.avatar_url as assigned_avatar
    FROM tasks t
    LEFT JOIN users uc ON uc.id = t.created_by
    LEFT JOIN users ua ON ua.id = t.assigned_to
    WHERE t.channel_id = $1
    ORDER BY
      CASE t.status WHEN 'todo' THEN 1 WHEN 'in_progress' THEN 2 WHEN 'done' THEN 3 END,
      CASE t.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 END,
      t.created_at DESC
  `, [req.params.channelId]);
  res.json(rows);
});

// Create task
router.post('/', auth, async (req, res) => {
  const { channel_id, title, description, assigned_to, priority, due_date, message_id } = req.body;
  try {
    const { rows } = await pool.query(`
      INSERT INTO tasks (channel_id, created_by, assigned_to, title, description, priority, due_date, message_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *
    `, [channel_id, req.user.id, assigned_to || null, title, description || null, priority || 'medium', due_date || null, message_id || null]);
    // Mark message as having a task
    if (message_id) {
      await pool.query(`UPDATE messages SET has_task=true WHERE id=$1`, [message_id]);
    }
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Update task status
router.patch('/:id', auth, async (req, res) => {
  const { status, assigned_to, priority, due_date, title, description } = req.body;
  const fields = [];
  const vals = [];
  let i = 1;
  if (status) { fields.push(`status=$${i++}`); vals.push(status); }
  if (assigned_to !== undefined) { fields.push(`assigned_to=$${i++}`); vals.push(assigned_to); }
  if (priority) { fields.push(`priority=$${i++}`); vals.push(priority); }
  if (due_date !== undefined) { fields.push(`due_date=$${i++}`); vals.push(due_date); }
  if (title) { fields.push(`title=$${i++}`); vals.push(title); }
  if (description !== undefined) { fields.push(`description=$${i++}`); vals.push(description); }
  fields.push(`updated_at=NOW()`);
  vals.push(req.params.id);
  const { rows } = await pool.query(
    `UPDATE tasks SET ${fields.join(',')} WHERE id=$${i} RETURNING *`,
    vals
  );
  res.json(rows[0]);
});

// Delete task
router.delete('/:id', auth, async (req, res) => {
  await pool.query(`DELETE FROM tasks WHERE id=$1 AND created_by=$2`, [req.params.id, req.user.id]);
  res.json({ ok: true });
});

module.exports = router;
