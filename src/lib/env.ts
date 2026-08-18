import { z } from "zod";

/**
 * Environment is parsed once, here. Every other module imports the typed result
 * rather than reading `process.env` directly, so a missing or malformed value
 * fails loudly at boot instead of silently degrading — notably AUTH_SECRET,
 * which must never fall back to a default.
 */
const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  AUTH_SECRET: z
    .string()
    .min(32, "AUTH_SECRET must be at least 32 characters (see .env.example)"),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(8),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((i) => `  ${i.path.join(".")}: ${i.message}`)
    .join("\n");
  throw new Error(`Invalid environment configuration:\n${details}`);
}

export const env = parsed.data;
