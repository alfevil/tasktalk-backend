require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);

const allowedOrigins = [
  (process.env.FRONTEND_URL || '').replace(/\/$/, ''),
  'http://localhost:5173',
  'http://localhost:3000',
].filter(Boolean);

const io = new Server(server, {
  cors: { origin: allowedOrigins, methods: ['GET','POST'], credentials: true },
  pingTimeout: 60000,
  pingInterval: 25000,
});

app.use(cors({
  origin: (origin, cb) => { if (!origin || allowedOrigins.includes(origin)) return cb(null, true); cb(null, true); },
  credentials: true,
}));
app.use(express.json());

app.use('/api/auth',     require('./routes/auth'));
app.use('/api/channels', require('./routes/channels'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/tasks',    require('./routes/tasks'));
app.use('/api/users',    require('./routes/users'));
app.use('/api/dm',       require('./routes/dm'));
app.use('/api/friends',  require('./routes/friends'));

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date() }));

require('./socket/handlers')(io);

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`TaskTalk server :${PORT}`));
