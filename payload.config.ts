import { postgresAdapter, sql } from '@payloadcms/db-postgres'
import { customType, index } from '@payloadcms/db-postgres/drizzle/pg-core'
import { buildConfig } from 'payload'
import sharp from 'sharp'

import { hsbEditor } from './blocks/lexical'
import { Categories } from './collections/Categories'
import { Comments } from './collections/Comments'
import { Media } from './collections/Media'
import { Notifications } from './collections/Notifications'
import { PostLikes } from './collections/PostLikes'
import { Posts } from './collections/Posts'
import { PostStats } from './collections/PostStats'
import { RateLimitBuckets } from './collections/RateLimitBuckets'
import { Readers } from './collections/Readers'
import { Redirects } from './collections/Redirects'
import { Tags } from './collections/Tags'
import { Users } from './collections/Users'
import { HomeCuration } from './globals/HomeCuration'
import { SiteSettings } from './globals/SiteSettings'
import { cleanupNotifications } from './jobs/cleanupNotifications'
import { cleanupRateLimits } from './jobs/cleanupRateLimits'
import { isCronAuthorised } from './lib/auth/cron'
import { config } from './lib/config'

import type { PostgresAdapterArgs } from '@payloadcms/db-postgres'

type SchemaHook = NonNullable<PostgresAdapterArgs['afterSchemaInit']>[number]

// One libvips worker thread for image processing, to fit the shared 2 vCPU VPS (Requirement 5.12).
sharp.concurrency(1)

const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector'
  },
})

/**
 * Adds the generated `posts.search_tsv` column and its GIN index (design section 3 and Posts data model).
 * Column names are the snake_case names Payload gives `title`, `excerpt` and `contentText`.
 * The expression is raw SQL so no bind parameters end up in the generated migration.
 */
const addSearchColumn: SchemaHook = ({ schema, extendTable }) => {
  const table = schema.tables.posts
  if (!table) return schema

  extendTable({
    table,
    columns: {
      searchTsv: tsvector('search_tsv').generatedAlwaysAs(
        sql.raw(
          `setweight(to_tsvector('english', coalesce(title, '')), 'A') || ` +
            `setweight(to_tsvector('english', coalesce(excerpt, '')), 'B') || ` +
            `setweight(to_tsvector('english', coalesce(content_text, '')), 'C')`,
        ),
      ),
    },
    extraConfig: (cols) => ({
      posts_search_tsv_idx: index('posts_search_tsv_idx').using('gin', cols.searchTsv),
    }),
  })

  return schema
}

export default buildConfig({
  secret: config.payloadSecret,
  db: postgresAdapter({
    // Small pool: one blog process on a shared VPS. Each Postgres connection costs a few MB of RAM.
    pool: { connectionString: config.databaseUri, max: 5 },
    push: false,
    migrationDir: './migrations',
    afterSchemaInit: [addSearchColumn],
  }),
  editor: hsbEditor,
  collections: [
    Users,
    Posts,
    Categories,
    Tags,
    Media,
    Readers,
    Comments,
    PostLikes,
    Notifications,
    PostStats,
    Redirects,
    RateLimitBuckets,
  ],
  globals: [SiteSettings, HomeCuration],
  graphQL: { disable: true },
  routes: { admin: '/admin' },
  admin: {
    user: Users.slug,
    components: {
      views: {
        dashboard: { Component: '/components/admin/Dashboard' },
      },
    },
    // Live preview iframe (Requirement 4.10). Returns null until the post has an id (first save).
    livePreview: {
      collections: ['posts'],
      url: ({ data }) =>
        data?.id === undefined || data?.id === null
          ? null
          : `${config.siteUrl}/live-preview/${encodeURIComponent(String(data.id))}`,
    },
  },
  // `schedulePublish` (Posts drafts) is added to `jobs.tasks` by Payload during sanitisation.
  // The REST endpoints GET /api/payload-jobs/handle-schedules and /api/payload-jobs/run accept only
  // the cron secret header (Requirements 4.8, 4.9). The Editor session is not enough.
  jobs: {
    tasks: [cleanupNotifications, cleanupRateLimits],
    access: {
      run: ({ req }) => isCronAuthorised(req.headers),
    },
  },
  sharp,
})
