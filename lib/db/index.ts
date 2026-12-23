import { neon, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema';

// `npm run dev:local` points the driver at a Postgres on this machine. Loopback only, so it cannot redirect production.
const local = process.env.LOCAL_DB_ENDPOINT;
if (local && /^http:\/\/127\.0\.0\.1:\d+\//.test(local)) neonConfig.fetchEndpoint = () => local;

export const db = drizzle(neon(process.env.DATABASE_URL!), { schema });
