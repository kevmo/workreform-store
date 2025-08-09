import { defineCollection, z } from 'astro:content';

const products = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string(),
    price: z.number(),
    image: z.string(),
    category: z.string(),
    stock: z.number(),
    featured: z.boolean().default(false),
    sku: z.string(),
  }),
});

export const collections = { products };