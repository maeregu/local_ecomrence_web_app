/**
 * Environment validation — fail fast on unsafe production config.
 */
const REQUIRED_IN_PRODUCTION = ['JWT_SECRET', 'DATABASE_URL'];

export function loadEnvConfig() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret === 'change-this-in-production' || jwtSecret.length < 32) {
    if (isProduction) {
      throw new Error(
        'JWT_SECRET must be set to a strong value (≥32 chars) in production. Refusing to start.'
      );
    }
    if (!jwtSecret) {
      console.warn('[config] JWT_SECRET missing — using insecure development default');
    } else if (jwtSecret === 'change-this-in-production' || jwtSecret.length < 32) {
      console.warn('[config] JWT_SECRET is weak — harden before production deploy');
    }
  }

  if (isProduction) {
    for (const key of REQUIRED_IN_PRODUCTION) {
      if (!process.env[key]) {
        throw new Error(`Missing required environment variable: ${key}`);
      }
    }

    const sandboxes = ['TELEBIRR_SANDBOX', 'CBE_BIRR_SANDBOX', 'CHAPA_SANDBOX'];
    for (const key of sandboxes) {
      if (process.env[key] !== 'false') {
        console.warn(`[config] ${key} is not false in production — payment providers may accept unsigned webhooks`);
      }
    }

    if (process.env.ALLOW_DEV_2FA_CODE === 'true') {
      throw new Error('ALLOW_DEV_2FA_CODE must not be true in production');
    }
  }

  return {
    nodeEnv,
    isProduction,
    isDevelopment: nodeEnv === 'development',
    port: Number(process.env.API_PORT) || 4000,
    jwtSecret: jwtSecret || 'change-this-in-production',
    databaseUrl: process.env.DATABASE_URL,
    corsOrigin: process.env.CORS_ORIGIN?.split(',').map((s) => s.trim()).filter(Boolean) || [
      'http://localhost:3000',
      'http://127.0.0.1:3000'
    ],
    trustProxy: process.env.TRUST_PROXY === 'true' || isProduction,
    allowDev2faCode: !isProduction && process.env.ALLOW_DEV_2FA_CODE !== 'false',
    logLevel: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug')
  };
}
