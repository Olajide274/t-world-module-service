import rateLimit from 'express-rate-limit';

const tooMany = (req, res) =>
  res.status(429).json({ error: 'Too many requests, please slow down' });

// Brute-force protection on login (per IP)
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_LOGIN_MAX) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: tooMany,
});

// Token-farming protection on summarize (per user)
export const summarizeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_SUMMARIZE_MAX) || 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user.id,
  handler: tooMany,
});
