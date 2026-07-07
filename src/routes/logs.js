import { Router } from 'express';
import { config } from '../config.js';
import { getRequestLogs } from '../db/database.js';

const router = Router();

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

router.get('/', (req, res) => {
  const page = parsePositiveInt(req.query.page, config.pagination.defaultPage);
  const perPage = Math.min(
    parsePositiveInt(req.query.perPage ?? req.query.limit, config.pagination.defaultLimit),
    config.pagination.maxLimit,
  );

  const offset = (page - 1) * perPage;
  const { data, total } = getRequestLogs({ limit: perPage, offset });
  const totalPages = total === 0 ? 0 : Math.ceil(total / perPage);

  res.json({
    data,
    pagination: {
      page,
      perPage,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1 && totalPages > 0,
    },
  });
});

export default router;
