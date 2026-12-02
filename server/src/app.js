import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { TranslatorUnavailableError } from './translator.js';

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
});

const translateBody = z.object({
  frames: z.array(z.string().min(100).max(1_500_000)).min(1).max(6),
  previous: z.string().max(500).optional(),
});

export function createApp({ db, translator, jwtSecret, tokenTtl = '30d', corsOrigin }) {
  if (!jwtSecret) throw new Error('jwtSecret is required');

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  // Only needed for the browser preview; native apps are not subject to CORS.
  if (corsOrigin) app.use(cors({ origin: corsOrigin.split(',') }));
  app.use(express.json({ limit: '8mb' }));

  const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: true, legacyHeaders: false });
  const translateLimiter = rateLimit({
    windowMs: 60_000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `u${req.user.id}`,
    validate: { keyGeneratorIpFallback: false },
  });

  const sign = (user) => jwt.sign({ sub: String(user.id) }, jwtSecret, { expiresIn: tokenTtl });

  function requireAuth(req, res, next) {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    try {
      const { sub } = jwt.verify(token, jwtSecret);
      // Deleted accounts must stop working immediately, even with an unexpired token.
      const user = db.prepare('SELECT id, email FROM users WHERE id = ?').get(Number(sub));
      if (!user) return res.status(401).json({ error: 'Account no longer exists' });
      req.user = user;
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  }

  app.get('/health', (_req, res) => res.json({ ok: true }));

  app.post('/api/auth/register', authLimiter, async (req, res) => {
    const parsed = credentials.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid email and a password of 8+ characters are required' });
    const { email, password } = parsed.data;

    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      return res.status(409).json({ error: 'Email already registered' });
    }
    const hash = await bcrypt.hash(password, 12);
    try {
      const { lastInsertRowid } = db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, hash);
      const user = { id: Number(lastInsertRowid), email };
      res.status(201).json({ token: sign(user), user });
    } catch {
      res.status(409).json({ error: 'Email already registered' });
    }
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const parsed = credentials.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid email or password' });
    const { email, password } = parsed.data;

    const row = db.prepare('SELECT id, email, password_hash FROM users WHERE email = ?').get(email);
    const ok = row && (await bcrypt.compare(password, row.password_hash));
    if (!ok) return res.status(401).json({ error: 'Invalid email or password' });
    res.json({ token: sign(row), user: { id: row.id, email: row.email } });
  });

  app.get('/api/account', requireAuth, (req, res) => res.json({ user: req.user }));

  // One authenticated call permanently removes the account and everything tied to it.
  app.delete('/api/account', requireAuth, (req, res) => {
    db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
    res.status(204).end();
  });

  app.post('/api/translate', requireAuth, translateLimiter, async (req, res) => {
    const parsed = translateBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Send 1-6 base64 JPEG frames' });
    try {
      res.json(await translator(parsed.data));
    } catch (err) {
      if (err instanceof TranslatorUnavailableError) return res.status(503).json({ error: 'Translation service is not configured' });
      console.error('translate failed:', err.message);
      res.status(502).json({ error: 'Translation failed, please try again' });
    }
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Payload too large' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'Internal error' });
  });

  return app;
}
