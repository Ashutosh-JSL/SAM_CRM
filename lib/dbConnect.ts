import * as sql from 'mssql';
import { getDatabaseConfig } from '@/lib/config';

let pool: sql.ConnectionPool | null = null;
let poolPromise: Promise<sql.ConnectionPool> | null = null;

function createPoolConfig(): sql.config {
  const db = getDatabaseConfig();

  return {
    server: db.server,
    database: db.database,
    user: db.user,
    password: db.password,
    port: db.port,
    options: {
      encrypt: true,
      trustServerCertificate: true,
    },
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30000,
    },
  };
}

/**
 * Returns a shared, connected SQL Server connection pool, coalescing concurrent connect calls.
 */
export async function getConnection(): Promise<sql.ConnectionPool> {
  if (pool?.connected) {
    return pool;
  }

  if (poolPromise) {
    return poolPromise;
  }

  poolPromise = (async () => {
    try {
      const nextPool = new sql.ConnectionPool(createPoolConfig());
      await nextPool.connect();
      pool = nextPool;
      return nextPool;
    } catch (error) {
      pool = null;
      console.error('Database connection failed:', error);
      throw error;
    } finally {
      poolPromise = null;
    }
  })();

  return poolPromise;
}
