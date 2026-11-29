import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';

const defaultPath = process.env.VERCEL ? ':memory:' : './data/spandan.sqlite';
const filename = process.env.DATABASE_PATH || defaultPath;
if (filename !== ':memory:') mkdirSync(dirname(resolve(filename)), { recursive: true, mode: 0o700 });
export const db = new DatabaseSync(filename, { timeout: 5000 });
if (filename !== ':memory:') db.exec('PRAGMA journal_mode=WAL;');
db.exec('PRAGMA foreign_keys=ON;');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

export type Row = Record<string, any>;
export type User = { id: string; name: string; email: string; phone: string; role: 'admin' | 'owner'; language: string; in_app: number };

const statements = new Map<string, ReturnType<DatabaseSync['prepare']>>();
function statement(sql: string) {
  let prepared = statements.get(sql);
  if (!prepared) {
    prepared = db.prepare(sql);
    statements.set(sql, prepared);
  }
  return prepared;
}
export const get = <T extends Row = Row>(sql: string, ...params: SQLInputValue[]) => statement(sql).get(...params) as T | undefined;
export const all = <T extends Row = Row>(sql: string, ...params: SQLInputValue[]) => statement(sql).all(...params) as T[];
export const run = (sql: string, ...params: SQLInputValue[]) => statement(sql).run(...params);
export function transaction<T>(work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export const now = () => new Date().toISOString();
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const secret = () => randomBytes(32).toString('base64url');
export const demo = process.env.DEMO_MODE !== 'false';

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

export function checkPassword(password: string, hash: string) {
  const [salt, key] = hash.split(':');
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(key, 'hex'));
}
