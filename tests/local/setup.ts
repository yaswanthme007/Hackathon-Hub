import { neonConfig } from '@neondatabase/serverless';
import { PROXY_PORT } from './proxy';

neonConfig.fetchEndpoint = () => `http://127.0.0.1:${PROXY_PORT}/sql`;
const url = `postgresql://postgres:dev@localhost/hh_test_${process.env.VITEST_POOL_ID ?? '1'}`;
process.env.TEST_DATABASE_URL = url;
// lib/db must never see the real database in a local run; the suffix keeps the "test != prod" guards true.
process.env.DATABASE_URL = `${url}?app=1`;
process.env.DATABASE_URL_UNPOOLED = `${url}?app=1`;
