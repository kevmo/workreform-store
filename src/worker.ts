/**
 * Worker Entrypoint
 * 
 * This file serves as the main entrypoint for Cloudflare Workers when using Astro.
 * It exports all Durable Objects and other Worker-specific bindings that need to be
 * available to the Astro application.
 * 
 * The Astro Cloudflare adapter uses this file to:
 * 1. Register Durable Objects with the Workers runtime
 * 2. Make Worker bindings available to Astro pages/endpoints via Astro.locals.runtime
 * 3. Enable local development with wrangler through a single `npm run dev` command
 * 
 * Without this file, you'd need to run Astro and Wrangler separately, making
 * development more complex.
 * 
 * Documentation: https://docs.astro.build/en/guides/integrations-guide/cloudflare/#custom-worker-entrypoint
 */

import { CartDurableObject } from './cart-do';
import queueConsumer from './queue-consumer';

// Export Durable Objects so Wrangler can register them
export { CartDurableObject };

// Default export required by Cloudflare Workers
// Astro will handle all routing, so this just returns 404
export default {
  async fetch(request: Request, env: any, ctx: ExecutionContext): Promise<Response> {
    return new Response('Not found', { status: 404 });
  },
  
  // Queue consumer for processing orders
  async queue(batch: any, env: any, ctx: ExecutionContext): Promise<void> {
    return queueConsumer.queue(batch, env, ctx);
  }
};