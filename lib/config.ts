export type DatabaseConfig = {
  server: string;
  database: string;
  user: string;
  password: string;
  port: number;
};

export type MailConfig = {
  user: string;
  password: string;
  registryKey: string;
  appId: string;
  baseUrl: string;
  skipSslVerify: boolean;
};

export type AuthConfig = {
  secret?: string;
};

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(
      `Missing required environment variable "${name}". Please check your .env.local file.`,
    );
  }

  return value;
}

export function getDatabaseConfig(): DatabaseConfig {
  return {
    server: requireEnv('DB_SERVER'),
    database: requireEnv('DB_DATABASE'),
    user: requireEnv('DB_USER'),
    password: requireEnv('DB_PASSWORD'),
    port: Number(process.env.DB_PORT) || 1433,
  };
}

export function getMailConfig(): MailConfig {
  return {
    user: process.env.MAIL_API_USER?.trim() ?? '',
    password: process.env.MAIL_API_PASSWORD?.trim() ?? '',
    registryKey: process.env.MAIL_API_REGISTRY_KEY?.trim() ?? '',
    appId: process.env.MAIL_API_APP_ID?.trim() ?? '',
    baseUrl:
      process.env.MAIL_API_BASE_URL?.trim() ||
      'https://jajitapps.jindalstainless.com:9234',
    skipSslVerify: process.env.MAIL_API_SKIP_SSL_VERIFY === 'true',
  };
}

export function getAuthConfig(): AuthConfig {
  return {
    secret: process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET,
  };
}
