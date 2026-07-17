import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'node:http';
import { initSchema } from './db.js';
import { authMiddleware } from './auth.js';
import { router as channelsRouter } from './routes/channels.js';
import { attachWsServer } from './ws/relay.js';

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/me', authMiddleware(), (req, res) => res.json(req.user));
app.use('/api/channels', authMiddleware(), channelsRouter);

const server = http.createServer(app);
attachWsServer(server);

const port = process.env.PORT || 4000;

initSchema()
  .then(() => {
    server.listen(port, () => console.log(`walkie-talkie server listening on :${port}`));
  })
  .catch((err) => {
    console.error('Failed to initialize database schema:', err);
    process.exit(1);
  });
