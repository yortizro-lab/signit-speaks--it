import { createApp } from './app.js';
import { openDb } from './db.js';
import { createOpenAITranslator } from './translator.js';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  console.error('JWT_SECRET must be set to a random string of at least 32 characters');
  process.exit(1);
}
if (!process.env.OPENAI_API_KEY) {
  console.warn('OPENAI_API_KEY is not set: /api/translate will return 503');
}

const db = openDb(process.env.DB_PATH || './signit.db');
const app = createApp({ db, translator: createOpenAITranslator(), jwtSecret, corsOrigin: process.env.CORS_ORIGIN });

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`SignIt server listening on :${port}`));
