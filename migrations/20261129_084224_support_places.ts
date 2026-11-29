import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_settings" ADD COLUMN "support_show_in_article" boolean DEFAULT true;
  ALTER TABLE "site_settings" ADD COLUMN "support_show_in_footer" boolean DEFAULT true;
  ALTER TABLE "site_settings" ADD COLUMN "support_show_in_panel" boolean DEFAULT true;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_settings" DROP COLUMN "support_show_in_article";
  ALTER TABLE "site_settings" DROP COLUMN "support_show_in_footer";
  ALTER TABLE "site_settings" DROP COLUMN "support_show_in_panel";`)
}
