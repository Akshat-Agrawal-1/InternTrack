import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDatabase } from './database.js';

const port = Number(process.env.INTERNTRACK_PORT ?? 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('INTERNTRACK_PORT must be an integer between 1 and 65535.');
  process.exit(1);
}

const db = openDatabase();
const app = createApp(db, fileURLToPath(new URL('../frontend/dist/', import.meta.url)));
const server = app.listen(port, '127.0.0.1', () => {
  console.log('InternTrack API at http://127.0.0.1:' + port);
});

server.once('error', error => {
  db.close();
  console.error(error.code === 'EADDRINUSE'
    ? 'InternTrack port ' + port + ' is already in use. Stop the other server or set INTERNTRACK_PORT.'
    : 'Could not start InternTrack: ' + error.message);
  process.exitCode = 1;
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => server.close(() => db.close()));
}
