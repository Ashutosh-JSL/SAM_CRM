import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { startServer } from 'next/dist/server/lib/start-server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '..');
const port = Number.parseInt(process.env.PORT || '3000', 10);
const hostname = process.env.HOSTNAME || undefined;

process.env.NODE_ENV = 'development';
process.env.NEXT_PRIVATE_START_TIME = Date.now().toString();

async function exitIfServerAlreadyRuns() {
  const lockPath = path.join(projectDir, '.next', 'dev', 'lock');

  try {
    const lock = fs.openSync(lockPath, 'r+');
    fs.closeSync(lock);
  } catch (error) {
    if (!['EBUSY', 'EACCES', 'EPERM'].includes(error.code)) {
      return;
    }

    try {
      const response = await fetch(`http://localhost:${port}`, {
        signal: AbortSignal.timeout(1000),
      });

      if (response.ok) {
        console.log(`Next dev server is already running at http://localhost:${port}`);
        process.exit(0);
      }
    } catch {
      // Let Next handle stale locks or unusual port states below.
    }
  }
}

await exitIfServerAlreadyRuns();

startServer({
  dir: projectDir,
  port,
  hostname,
  isDev: true,
  allowRetry: true,
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
