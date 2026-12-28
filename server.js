import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Serve only public website assets (keeps dotfiles and config files private)
app.use(
  '/assets',
  express.static(path.join(__dirname, 'assets'), {
    fallthrough: true,
    maxAge: '1h',
    dotfiles: 'deny',
  })
);

app.get('/styles.css', (_req, res) => {
  res.type('text/css').sendFile(path.join(__dirname, 'styles.css'));
});

app.get('/app.js', (_req, res) => {
  res.type('application/javascript').sendFile(path.join(__dirname, 'app.js'));
});

app.get('/README.md', (_req, res) => {
  res
    .set('Cache-Control', 'no-cache')
    .type('text/markdown; charset=utf-8')
    .sendFile(path.join(__dirname, 'README.md'));
});

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/index.html', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use((_req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Profile server running at http://${HOST}:${PORT}`);
});
