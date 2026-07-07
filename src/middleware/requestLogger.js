import { insertRequestLog } from '../db/database.js';

function resolveClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function requestLogger(req, res, next) {
  const startTime = process.hrtime.bigint();

  res.on('finish', () => {
    const endTime = process.hrtime.bigint();
    const responseTimeMs = Number(endTime - startTime) / 1_000_000;

    try {
      insertRequestLog({
        ipAddress: resolveClientIp(req),
        method: req.method,
        path: req.originalUrl || req.url,
        statusCode: res.statusCode,
        responseTimeMs: Math.round(responseTimeMs * 100) / 100,
        userAgent: req.get('user-agent') || null,
        referer: req.get('referer') || null,
        contentLength: res.get('content-length')
          ? Number(res.get('content-length'))
          : null,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Failed to write request log:', err.message);
    }
  });

  next();
}
