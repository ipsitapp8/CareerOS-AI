import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().url().default('postgresql://postgres:postgres@localhost:5432/career_os_ai'),
  NEXTAUTH_SECRET: z.string().min(8).default('default-nextauth-secret-key-change-in-production'),
  NEXTAUTH_URL: z.string().url().default('http://localhost:3000'),
  OPENAI_API_KEY: z.string().optional(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

const parseEnv = () => {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error('❌ Invalid environment variables:', result.error.format());
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Invalid environment variables configuration');
    }
    return result.data || ({} as z.infer<typeof envSchema>);
  }
  return result.data;
};

export const env = parseEnv();
