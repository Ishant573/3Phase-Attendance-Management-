import express from 'express';
import path from 'path';
import { cookieSessionMiddleware } from './src/session.js';
import { attachLocals, createRouter, MEDIA_DIR } from './src/routes.js';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.set('trust proxy', true);
app.set('view engine', 'ejs');
app.set('views', path.join(process.cwd(), 'views'));

app.use('/static', express.static(path.join(process.cwd(), 'static')));
app.use('/media', express.static(MEDIA_DIR));
app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(cookieSessionMiddleware);
app.use(attachLocals);
app.use('/', createRouter());

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Attendance Management System running at http://0.0.0.0:${PORT}`);
});
