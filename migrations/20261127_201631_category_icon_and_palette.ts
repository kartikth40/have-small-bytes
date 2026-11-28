import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_categories_color" AS ENUM('blue', 'teal', 'amber', 'indigo', 'rose', 'plum', 'terracotta', 'green', 'sage', 'slate');
  CREATE TYPE "public"."enum_categories_icon" AS ENUM('chip', 'flask', 'sigma', 'planet', 'brain', 'lightbulb', 'columns', 'globe', 'sprout', 'book', 'hash');
  ALTER TABLE "categories" ADD COLUMN "color" "enum_categories_color" DEFAULT 'slate';
  ALTER TABLE "categories" ADD COLUMN "icon" "enum_categories_icon" DEFAULT 'hash';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "categories" DROP COLUMN "color";
  ALTER TABLE "categories" DROP COLUMN "icon";
  DROP TYPE "public"."enum_categories_color";
  DROP TYPE "public"."enum_categories_icon";`)
}
