import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Optional text overrides for social previews. The page and RSS use the post's
// own title and description.
const preview = z.object({
  title: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
  alt: z.string().min(1).optional(),
});

const posts = defineCollection({
  loader: glob({
    pattern: '**/index.{md,mdx}',
    base: './src/content/posts',
    // Posts are co-located in folders with their images/videos:
    //   posts/<slug>/index.mdx
    //   posts/<slug>/screenshot.png
    //   posts/<slug>/demo.webm
    // Strip the trailing "/index" so the URL stays /posts/<slug>.
    generateId: ({ entry }) => entry.replace(/\/index\.(md|mdx)$/, '').replace(/\.(md|mdx)$/, ''),
  }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    pubDate: z.coerce.date(),
    authorship: z.enum(['filip', 'with-codex', 'with-claude']),
    updatedDate: z.coerce.date().optional(),
    draft: z.boolean().default(false),
    tags: z.array(z.string()).default([]),
    // scripts/gen-og.mjs reads src relative to the post and icon from public/.
    og: z
      .discriminatedUnion('kind', [
        preview.extend({ kind: z.literal('title') }),
        preview.extend({ kind: z.literal('snippet'), lang: z.string().min(1), code: z.string().min(1) }),
        preview.extend({ kind: z.literal('screenshot'), src: z.string().min(1) }),
        preview.extend({
          kind: z.literal('cover'),
          label: z.string().min(1),
          icon: z.string().min(1),
          src: z.string().min(1),
        }),
      ])
      .optional(),
  }),
});

export const collections = { posts };
