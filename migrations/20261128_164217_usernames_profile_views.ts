import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "readers" ADD COLUMN "display_name_key" varchar;
  CREATE UNIQUE INDEX "readers_display_name_key_idx" ON "readers" USING btree ("display_name_key");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "readers_display_name_key_idx";
  ALTER TABLE "readers" DROP COLUMN "display_name_key";`)
}
