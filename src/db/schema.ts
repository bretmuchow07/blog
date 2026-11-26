import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

// ─── posts ────────────────────────────────────────────────────────────────────
// Central content table. All blog articles live here.
// tags column stores a JSON-encoded string array: '["tag1","tag2"]'
// ─────────────────────────────────────────────────────────────────────────────
export const posts = sqliteTable(
  'posts',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    slug: text('slug').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),

    // Raw Markdown / MDX body stored as a plain string
    content: text('content').notNull().default(''),

    // JSON-encoded string array e.g. '["nextjs","design"]'
    tags: text('tags').notNull().default('[]'),

    // Optional series grouping (e.g. "Vibe Coding Series")
    series: text('series'),

    featured: integer('featured', { mode: 'boolean' }).notNull().default(false),
    draft: integer('draft', { mode: 'boolean' }).notNull().default(true),

    // Null until explicitly published (stored as unix timestamp)
    pub_date: integer('pub_date', { mode: 'timestamp' }),

    created_at: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),

    updated_at: integer('updated_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex('posts_slug_idx').on(table.slug),
    index('posts_pub_date_idx').on(table.pub_date),
    index('posts_draft_idx').on(table.draft),
  ]
);

// ─── images ───────────────────────────────────────────────────────────────────
// Uploaded article images stored in D1 and served via /api/images/[id]
// ─────────────────────────────────────────────────────────────────────────────
export const images = sqliteTable('images', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  filename: text('filename').notNull(),
  mime_type: text('mime_type').notNull(),
  size: integer('size').notNull(),
  data: text('data').notNull(), // Base64-encoded image bytes
  created_at: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ─── TypeScript types inferred from schema ────────────────────────────────────
export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;
export type ImageRecord = typeof images.$inferSelect;
export type NewImageRecord = typeof images.$inferInsert;
