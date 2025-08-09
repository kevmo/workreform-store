/**
 * Astro Configuration
 * 
 * Configures Astro to work with Cloudflare Workers and Durable Objects.
 * The workerEntryPoint option allows us to run everything through a single
 * development server, eliminating the need to run Astro and Wrangler separately.
 * 
 * Documentation: https://docs.astro.build/en/guides/integrations-guide/cloudflare/
 */

// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: cloudflare({
    mode: 'directory',
    functionPerRoute: false,
    platformProxy: {
      enabled: true
    },
    workerEntryPoint: {
      path: './src/worker.ts',
      namedExports: ['CartDurableObject']
    },
    routes: {
      extend: {
        include: ['/api/*'],
        exclude: []
      }
    }
  }),
  vite: {
    build: {
      minify: false // Easier debugging in development
    }
  }
});
