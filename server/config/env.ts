import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  sessionSecret:
    process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
      ? process.env.SESSION_SECRET.trim()
      : runtimeFallbackSecret,
  db: {
    host: (process.env.DB_HOST ?? '').trim(),
    port: Number(process.env.DB_PORT || 3306),
    user: (process.env.DB_USER ?? '').trim(),
    password: process.env.DB_PASSWORD ?? '',
    name: (process.env.DB_NAME ?? 'bekoji_hospital_db').trim(),
    sqlitePath: (process.env.SQLITE_DB_PATH ?? './data/bekoji_hospital.db').trim(),
  },
};

export function isMysqlConfigured(): boolean {
  return Boolean(env.db.host && env.db.user && env.db.name);
}
