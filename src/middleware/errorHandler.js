export function errorHandler(err, req, res, next) {
  const isDev = process.env.NODE_ENV !== 'production';

  if (err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid ID format' });
  }

  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return res.status(422).json({ error: 'Validation failed', details });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return res.status(409).json({ error: `${field} already exists` });
  }

  if (err.status) {
    return res.status(err.status).json({ error: err.message });
  }

  console.error('[error]', err);

  res.status(500).json({
    error: 'Internal server error',
    ...(isDev && { detail: err.message, stack: err.stack }),
  });
}
