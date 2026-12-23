// Runs the suite against the Neon test branch (TEST_DATABASE_URL). Cross-platform env setter.
import { spawnSync } from 'node:child_process';
const r = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, TEST_TARGET: 'neon' },
});
process.exit(r.status ?? 1);
