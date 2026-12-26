import { Router } from 'express';
import { verifyToken } from '../helper/jwt.js';
import { subscribeRealtime } from '../helper/realtime.js';

const router = Router();

// Server-Sent Events stream (supports httpOnly cookie OR ?token=<jwt> query param for EventSource)
router.get('/', (req, res) => {
  let token = req.cookies?.token || null;
  if (!token && typeof req.query.token === 'string' && req.query.token.trim()) {
    token = req.query.token.trim();
  }
  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }

  let user = null;
  if (token) {
    try {
      const decoded = verifyToken(token);
      if (decoded?.id && decoded?.userType) {
        user = { id: Number(decoded.id), userType: decoded.userType };
      }
    } catch {
      user = null;
    }
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write('retry: 2000\n');
  res.write(
    `event: connected\ndata: ${JSON.stringify({
      authenticated: Boolean(user),
      role: user?.userType || 'guest',
      timestamp: new Date().toISOString(),
    })}\n\n`
  );

  const unsubscribe = subscribeRealtime({ user }, res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': keep-alive\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

export default router;
