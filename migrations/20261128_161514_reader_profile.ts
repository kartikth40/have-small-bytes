import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "readers" ADD COLUMN "bio" varchar;
  ALTER TABLE "readers" ADD COLUMN "location" varchar;
  ALTER TABLE "readers" ADD COLUMN "pronouns" varchar;
  ALTER TABLE "readers" ADD COLUMN "website" varchar;
  ALTER TABLE "readers" ADD COLUMN "social_github" varchar;
  ALTER TABLE "readers" ADD COLUMN "social_x" varchar;
  ALTER TABLE "readers" ADD COLUMN "social_linkedin" varchar;
  ALTER TABLE "readers" ADD COLUMN "social_bluesky" varchar;
  ALTER TABLE "readers" ADD COLUMN "show_email" boolean DEFAULT false;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "readers" DROP COLUMN "bio";
  ALTER TABLE "readers" DROP COLUMN "location";
  ALTER TABLE "readers" DROP COLUMN "pronouns";
  ALTER TABLE "readers" DROP COLUMN "website";
  ALTER TABLE "readers" DROP COLUMN "social_github";
  ALTER TABLE "readers" DROP COLUMN "social_x";
  ALTER TABLE "readers" DROP COLUMN "social_linkedin";
  ALTER TABLE "readers" DROP COLUMN "social_bluesky";
  ALTER TABLE "readers" DROP COLUMN "show_email";`)
}
