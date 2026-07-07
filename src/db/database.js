import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { config } from '../config.js';

let db;

export function getDb() {
  if (!db) {
    const dir = path.dirname(config.dbPath);
    fs.mkdirSync(dir, { recursive: true });

    db = new Database(config.dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    db.exec(`
      CREATE TABLE IF NOT EXISTS request_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ip_address TEXT NOT NULL,
        method TEXT NOT NULL,
        path TEXT NOT NULL,
        status_code INTEGER NOT NULL,
        response_time_ms REAL NOT NULL,
        user_agent TEXT,
        referer TEXT,
        content_length INTEGER,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_request_logs_created_at
        ON request_logs (created_at DESC);

      CREATE INDEX IF NOT EXISTS idx_request_logs_ip_address
        ON request_logs (ip_address);
    `);
  }

  return db;
}

let insertLogStmt;
let countLogsStmt;
let selectLogsStmt;

function initStatements() {
  const database = getDb();

  insertLogStmt = database.prepare(`
    INSERT INTO request_logs (
      ip_address,
      method,
      path,
      status_code,
      response_time_ms,
      user_agent,
      referer,
      content_length,
      created_at
    ) VALUES (
      @ipAddress,
      @method,
      @path,
      @statusCode,
      @responseTimeMs,
      @userAgent,
      @referer,
      @contentLength,
      @createdAt
    )
  `);

  countLogsStmt = database.prepare('SELECT COUNT(*) AS total FROM request_logs');

  selectLogsStmt = database.prepare(`
    SELECT
      id,
      ip_address AS ipAddress,
      method,
      path,
      status_code AS statusCode,
      response_time_ms AS responseTimeMs,
      user_agent AS userAgent,
      referer,
      content_length AS contentLength,
      created_at AS createdAt
    FROM request_logs
    ORDER BY created_at DESC, id DESC
    LIMIT ? OFFSET ?
  `);
}

export function insertRequestLog(entry) {
  if (!insertLogStmt) initStatements();
  insertLogStmt.run(entry);
}

export function getRequestLogs({ limit, offset }) {
  if (!selectLogsStmt) initStatements();
  const total = countLogsStmt.get().total;
  const data = selectLogsStmt.all(limit, offset);

  return { data, total };
}

export function closeDb() {
  if (db) {
    db.close();
    db = undefined;
  }
}
