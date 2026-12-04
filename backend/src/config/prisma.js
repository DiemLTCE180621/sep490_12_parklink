const { PrismaClient } = require('@prisma/client');

// Keep the pool small for databases with a low max_connections limit.
// An explicit connection_limit in DATABASE_URL takes precedence.
const databaseUrl = process.env.DATABASE_URL;
const datasourceUrl = databaseUrl && new URL(databaseUrl);
if (datasourceUrl && !datasourceUrl.searchParams.has('connection_limit')) {
  datasourceUrl.searchParams.set('connection_limit', '3');
}

const prisma = new PrismaClient({
  ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl.toString() } } } : {}),
  log: process.env.NODE_ENV === 'development' ? ['query', 'info', 'warn', 'error'] : ['error'],
});

module.exports = prisma;
