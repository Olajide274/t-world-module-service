export function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  if (err.code === 'LIMIT_FILE_SIZE') status = 413;
  else if (err.code === 11000) status = 409;
  else if (err.name === 'CastError' || err.name === 'ValidationError') status = 400;

  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Internal server error' : err.message });
}
