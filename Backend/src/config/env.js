import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const BACKEND_ROOT = path.resolve(__dirname, '../..');
export const ENV_FILE_PATH = path.resolve(__dirname, 'config.env');

dotenv.config({ path: ENV_FILE_PATH });

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),

  DB_HOST: z.string().trim().min(1).default('localhost'),
  DB_USER: z.string().trim().min(1).default('root'),
  DB_PASS: z.string().default(''),
  DB_NAME: z.string().trim().min(1).default('pinkpath'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DATABASE_URL: z.string().trim().optional(),

  JWT_SECRET: z.string().trim().min(6, 'JWT_SECRET must be at least 6 characters'),
  JWT_EXPIRE: z.string().trim().min(1).default('7d'),
  COOKIE_EXPIRE: z.coerce.number().int().positive().default(15),

  UPLOAD_DIR: z.string().trim().min(1).default('uploads'),
  MAX_FILE_SIZE_MB: z.coerce.number().positive().max(25).default(5),

  FACE_AUTH_PROVIDER: z.enum(['manual', 'facepp', 'http', 'dev_mock']).default('manual'),
  FACE_CONFIDENCE_THRESHOLD: z.coerce.number().min(0).max(100).default(75),
  FACEPP_API_KEY: z.string().trim().optional().default(''),
  FACEPP_API_SECRET: z.string().trim().optional().default(''),
  FACEPP_API_URL: z
    .string()
    .trim()
    .default('https://api-us.faceplusplus.com/facepp/v3/detect'),
  FACE_AUTH_SERVICE_URL: z.string().trim().optional().default(''),

  BASE_FARE_AUTO: z.coerce.number().nonnegative().default(30),
  PER_KM_FARE_AUTO: z.coerce.number().nonnegative().default(15),
  MIN_FARE_AUTO: z.coerce.number().nonnegative().default(40),

  ADMIN_SEED_NAME: z.string().trim().default('Super Admin'),
  ADMIN_SEED_EMAIL: z.string().trim().default('admin@pinkpath.local'),
  ADMIN_SEED_PHONE: z.string().trim().default('9999999999'),
  ADMIN_SEED_PASSWORD: z.string().default('Admin@12345'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('\n  - ');
  throw new Error(`Invalid environment configuration in ${ENV_FILE_PATH}:\n  - ${details}`);
}

const raw = parsed.data;

const encodedUser = encodeURIComponent(raw.DB_USER);
const encodedPass = encodeURIComponent(raw.DB_PASS);
const databaseUrl =
  raw.DATABASE_URL && raw.DATABASE_URL.length > 0
    ? raw.DATABASE_URL
    : `mysql://${encodedUser}:${encodedPass}@${raw.DB_HOST}:${raw.DB_PORT}/${raw.DB_NAME}`;

const uploadRootPath = path.isAbsolute(raw.UPLOAD_DIR)
  ? raw.UPLOAD_DIR
  : path.resolve(BACKEND_ROOT, raw.UPLOAD_DIR);

export const env = Object.freeze({
  port: raw.PORT,
  nodeEnv: raw.NODE_ENV,
  isProduction: raw.NODE_ENV === 'production',
  corsOrigins: raw.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),

  db: Object.freeze({
    host: raw.DB_HOST,
    user: raw.DB_USER,
    password: raw.DB_PASS,
    database: raw.DB_NAME,
    port: raw.DB_PORT,
    url: databaseUrl,
  }),

  jwt: Object.freeze({
    secret: raw.JWT_SECRET,
    expire: raw.JWT_EXPIRE,
    cookieExpireDays: raw.COOKIE_EXPIRE,
  }),

  upload: Object.freeze({
    dir: raw.UPLOAD_DIR,
    rootPath: uploadRootPath,
    maxFileSizeMb: raw.MAX_FILE_SIZE_MB,
    maxFileSizeBytes: Math.floor(raw.MAX_FILE_SIZE_MB * 1024 * 1024),
  }),

  faceAuth: Object.freeze({
    provider: raw.FACE_AUTH_PROVIDER,
    confidenceThreshold: raw.FACE_CONFIDENCE_THRESHOLD,
    faceppApiKey: raw.FACEPP_API_KEY,
    faceppApiSecret: raw.FACEPP_API_SECRET,
    faceppApiUrl: raw.FACEPP_API_URL,
    serviceUrl: raw.FACE_AUTH_SERVICE_URL,
  }),

  fares: Object.freeze({
    auto: {
      base: raw.BASE_FARE_AUTO,
      perKm: raw.PER_KM_FARE_AUTO,
      min: raw.MIN_FARE_AUTO,
    },
  }),

  adminSeed: Object.freeze({
    name: raw.ADMIN_SEED_NAME,
    email: raw.ADMIN_SEED_EMAIL,
    phone: raw.ADMIN_SEED_PHONE,
    password: raw.ADMIN_SEED_PASSWORD,
  }),
});

export default env;
