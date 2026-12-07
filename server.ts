import express from 'express';
import session from 'express-session';
import path from 'path';
import { attachLocals, createRouter, MEDIA_DIR } from './src/routes.js';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(process.cwd(), 'views'));

app.use('/static', express.static(path.join(process.cwd(), 'static')));
app.use('/media', express.static(MEDIA_DIR));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'attendance-system-dev-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      maxAge: 86400 * 1000,
      sameSite: 'lax',
      secure: false,
    },
  })
);

// Ensure session cookies persist inside cross-site HTTPS iframes as well as HTTP localhost
app.use((req, _res, next) => {
  if (req.secure && req.session) {
    req.session.cookie.sameSite = 'none';
    req.session.cookie.secure = true;
  }
  next();
});

app.use(attachLocals);
app.use('/', createRouter());

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Attendance Management System running at http://0.0.0.0:${PORT}`);
});
