import { defineConfig } from 'vitest/config';
import { config } from 'dotenv';
import path from 'node:path';

config({ path: '.env.local', quiet: true });

// `npm test`: local Postgres, one database per worker, parallel files.
// `npm run test:neon`: the Neon test branch; files share one database, so they run one at a time.
const neon = process.env.TEST_TARGET === 'neon';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    hookTimeout: 60_000,
    testTimeout: neon ? 60_000 : 20_000,
    ...(neon
      ? { fileParallelism: false }
      : { globalSetup: ['tests/local/global.ts'], setupFiles: ['tests/local/setup.ts'], maxWorkers: 6 }),
  },
  resolve: { alias: { '@': path.resolve(__dirname) } },
});
