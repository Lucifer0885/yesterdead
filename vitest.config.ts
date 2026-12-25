import { defineConfig } from 'vitest/config';

// Kept apart from vite.config.ts, whose Cloudflare plugin the tests do not need.
export default defineConfig({ test: { include: ['test/**/*.test.ts'] } });
