import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { Room } from './room.js';

const app = express();
app.use(cors());

// Healthcheck: { ok: true }
app.get(['/', '/health'], (_req, res) => {
  res.json({ ok: true });
});

const server = createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
});

// Один экземпляр комнаты (и внутри неё один Game) на весь сервер.
const room = new Room(io);

io.on('connection', (socket) => {
  room.handleConnection(socket);
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => {
  console.log(`kozel server listening on http://localhost:${port}`);
});
