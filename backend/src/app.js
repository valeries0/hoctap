const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const swagger = require('swagger-ui-express');
const health = require('./routes/health');
const api = require('./routes');
const spec = require('./docs/openapi');
const { notFound, errorHandler } = require('./middlewares/error');

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/docs', swagger.serve, swagger.setup(spec));
app.use('/api/health', health);
app.use('/api', api);
app.use(notFound, errorHandler);
module.exports = app;
