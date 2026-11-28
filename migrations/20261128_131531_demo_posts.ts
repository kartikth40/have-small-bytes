import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "posts" ADD COLUMN "demo" boolean DEFAULT false;
  ALTER TABLE "_posts_v" ADD COLUMN "version_demo" boolean DEFAULT false;
  CREATE INDEX "posts_demo_idx" ON "posts" USING btree ("demo");
  CREATE INDEX "_posts_v_version_version_demo_idx" ON "_posts_v" USING btree ("version_demo");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "posts_demo_idx";
  DROP INDEX "_posts_v_version_version_demo_idx";
  ALTER TABLE "posts" DROP COLUMN "demo";
  ALTER TABLE "_posts_v" DROP COLUMN "version_demo";`)
}
