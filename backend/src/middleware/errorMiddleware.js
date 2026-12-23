export function errorMiddleware(err, req, res, _next) {
  const status = err.statusCode || 500;
  if (status >= 500) {
    console.error('[API Error]', err);
  }
  res.status(status).json({
    success: false,
    message: status >= 500 ? 'Internal server error.' : (err.message || 'Request failed.'),
  });
}
