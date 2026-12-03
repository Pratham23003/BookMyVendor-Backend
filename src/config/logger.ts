import winston from 'winston';
import { env } from './env.js';

const { combine, timestamp, errors, json, printf, colorize } = winston.format;

const devFormat = combine(
  colorize({ all: true }),
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  errors({ stack: true }),
  printf(({ level, message, timestamp: ts, stack, ...meta }) => {
    const metaEntries = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
    const stackTrace = typeof stack === 'string' ? `\n${stack}` : '';
    return `[${String(ts)}] ${level}: ${String(message)}${metaEntries}${stackTrace}`;
  })
);

const prodFormat = combine(
  timestamp(),
  errors({ stack: true }),
  json()
);

export const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  defaultMeta: { service: 'bookmyvendor-backend' },
  format: env.NODE_ENV === 'production' ? prodFormat : devFormat,
  transports: [new winston.transports.Console()],
});
