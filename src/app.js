const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const env = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

const origins = env.corsOrigin === '*' ? '*' : env.corsOrigin.split(',').map((o) => o.trim());

app.disable('x-powered-by');
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        // Product photos may come from any website, so the dashboard has to show them.
        'img-src': ["'self'", 'data:', 'blob:', 'https:', 'http:'],
        // Not needed here, and it would break images when the API runs over plain http.
        'upgrade-insecure-requests': null,
      },
    },
  }),
);
app.use(cors({ origin: origins }));
app.use(express.json({ limit: '100kb' }));
if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));

// Product photos placed in shop_api/public/images are served at /images/<file>
app.use(
  '/images',
  express.static(path.join(__dirname, '..', 'public', 'images'), { maxAge: '7d' }),
);

// Admin dashboard (plain HTML/CSS/JS): http://localhost:3000/admin/
app.use('/admin', express.static(path.join(__dirname, '..', 'public', 'admin')));

app.use(
  '/api',
  rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false }),
);

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;