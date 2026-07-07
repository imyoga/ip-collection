import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

function getRootDir() {
  if (typeof __dirname !== 'undefined') {
    return __dirname;
  }

  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

dotenv.config({ path: path.join(getRootDir(), '.env') });

const rootDir = getRootDir();

export const config = {
  port: Number(process.env.PORT) || 3000,
  dbPath: process.env.DB_PATH
    ? path.resolve(rootDir, process.env.DB_PATH)
    : path.join(rootDir, 'data', 'requests.db'),
  pagination: {
    defaultLimit: 20,
    maxLimit: 100,
    defaultPage: 1,
  },
};
