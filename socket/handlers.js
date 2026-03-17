const jwt = require('jsonwebtoken');
const pool = require('../db');

module.exports = (io) => {
  // Auth middleware for socket
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('No token'));
    try {
      socket.user = jwt.verify(token, process.env.JWT_SECRET);
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user.id;
    console.log(`User connected: ${socket.user.username}`);

    // Set user online
    await pool.query(`UPDATE users SET status='online' WHERE id=$1`, [userId]);
    io.emit('user:status', { userId, status: 'online' });

    // Join user's channels automatically
    const { rows: channels } = await pool.query(`
      SELECT channel_id FROM channel_members WHERE user_id=$1
    `, [userId]);
    channels.forEach(c => socket.join(`channel:${c.channel_id}`));
    socket.join(`user:${userId}`);

    // ── MESSAGES ──
    socket.on('message:send', async ({ channelId, content, replyTo }) => {
      try {
        const { rows } = await pool.query(`
          INSERT INTO messages (channel_id, sender_id, content, reply_to)
          VALUES ($1,$2,$3,$4)
          RETURNING *
        `, [channelId, userId, content, replyTo || null]);
        const msg = rows[0];
        // Fetch sender info
        const { rows: uRows } = await pool.query(
          `SELECT username, display_name, avatar_url FROM users WHERE id=$1`, [userId]
        );
        const full = { ...msg, ...uRows[0] };
        io.to(`channel:${channelId}`).emit('message:new', full);
      } catch (e) {
        socket.emit('error', e.message);
      }
    });

    // ── DM ──
    socket.on('dm:send', async ({ receiverId, content }) => {
      try {
        const { rows } = await pool.query(`
          INSERT INTO direct_messages (sender_id, receiver_id, content)
          VALUES ($1,$2,$3) RETURNING *
        `, [userId, receiverId, content]);
        const dm = rows[0];
        const { rows: uRows } = await pool.query(
          `SELECT username, display_name, avatar_url FROM users WHERE id=$1`, [userId]
        );
        const full = { ...dm, ...uRows[0] };
        // Send to both sender and receiver
        io.to(`user:${userId}`).emit('dm:new', full);
        io.to(`user:${receiverId}`).emit('dm:new', full);
      } catch (e) {
        socket.emit('error', e.message);
      }
    });

    // ── TASKS ──
    socket.on('task:update', async ({ taskId, status }) => {
      try {
        const { rows } = await pool.query(
          `UPDATE tasks SET status=$1, updated_at=NOW() WHERE id=$2 RETURNING *`,
          [status, taskId]
        );
        const task = rows[0];
        io.to(`channel:${task.channel_id}`).emit('task:updated', task);
      } catch (e) {
        socket.emit('error', e.message);
      }
    });

    // ── TYPING ──
    socket.on('typing:start', ({ channelId }) => {
      socket.to(`channel:${channelId}`).emit('typing:update', {
        userId, username: socket.user.username, channelId, typing: true
      });
    });
    socket.on('typing:stop', ({ channelId }) => {
      socket.to(`channel:${channelId}`).emit('typing:update', {
        userId, username: socket.user.username, channelId, typing: false
      });
    });

    // ── JOIN CHANNEL ──
    socket.on('channel:join', ({ channelId }) => {
      socket.join(`channel:${channelId}`);
    });

    // ── DISCONNECT ──
    socket.on('disconnect', async () => {
      await pool.query(`UPDATE users SET status='offline' WHERE id=$1`, [userId]);
      io.emit('user:status', { userId, status: 'offline' });
      console.log(`User disconnected: ${socket.user.username}`);
    });
  });
};
