import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_settings" ADD COLUMN "features_readers" boolean DEFAULT true;
  ALTER TABLE "site_settings" ADD COLUMN "features_comments" boolean DEFAULT true;
  ALTER TABLE "site_settings" ADD COLUMN "features_likes" boolean DEFAULT true;
  ALTER TABLE "site_settings" ADD COLUMN "features_notifications" boolean DEFAULT true;
  ALTER TABLE "site_settings" ADD COLUMN "features_show_demo_posts" boolean DEFAULT false;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_settings" DROP COLUMN "features_readers";
  ALTER TABLE "site_settings" DROP COLUMN "features_comments";
  ALTER TABLE "site_settings" DROP COLUMN "features_likes";
  ALTER TABLE "site_settings" DROP COLUMN "features_notifications";
  ALTER TABLE "site_settings" DROP COLUMN "features_show_demo_posts";`)
}
