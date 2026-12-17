// Runs the integration tests against a throw-away copy of the database so real school data is never touched.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sms-test-'));
const result = spawnSync(process.execPath, [path.join(root, 'tests', 'integration.test.js')], {
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'test', SMS_DATA_DIR: tmp },
});
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(result.status ?? 1);
