import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOG_DIR = path.resolve(__dirname, '../../data/logs');

if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

function getLogFile(): string {
  const date = new Date().toISOString().slice(0, 10);
  return path.join(LOG_DIR, `weekly-report-${date}.log`);
}

function formatLog(level: string, message: string, meta?: unknown): string {
  const ts = new Date().toISOString();
  const metaStr = meta !== undefined ? ` ${JSON.stringify(meta)}` : '';
  return `[${ts}] [${level}] ${message}${metaStr}`;
}

export const logger = {
  info(message: string, meta?: unknown) {
    const line = formatLog('INFO', message, meta);
    console.log(line);
    try {
      fs.appendFileSync(getLogFile(), line + '\n');
    } catch {
      // ignore
    }
  },
  error(message: string, meta?: unknown) {
    const line = formatLog('ERROR', message, meta);
    console.error(line);
    try {
      fs.appendFileSync(getLogFile(), line + '\n');
    } catch {
      // ignore
    }
  },
  warn(message: string, meta?: unknown) {
    const line = formatLog('WARN', message, meta);
    console.warn(line);
    try {
      fs.appendFileSync(getLogFile(), line + '\n');
    } catch {
      // ignore
    }
  },
};

export default logger;
