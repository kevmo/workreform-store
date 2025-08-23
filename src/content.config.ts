import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const products = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './src/content/products'
  }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    price: z.number(),
    image: z.string(),
    category: z.string(),
    stock: z.number(),
    featured: z.boolean().default(false),
    sku: z.string(),
    stripeProductId: z.string(),
    stripePriceId: z.string(),
  }),
});

export const collections = { products };