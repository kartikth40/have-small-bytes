import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "view_receipts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"counted_at" timestamp(3) with time zone NOT NULL,
  	"count" numeric DEFAULT 1 NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "view_receipts_id" integer;
  CREATE UNIQUE INDEX "view_receipts_key_idx" ON "view_receipts" USING btree ("key");
  CREATE INDEX "view_receipts_counted_at_idx" ON "view_receipts" USING btree ("counted_at");
  CREATE INDEX "view_receipts_updated_at_idx" ON "view_receipts" USING btree ("updated_at");
  CREATE INDEX "view_receipts_created_at_idx" ON "view_receipts" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_view_receipts_fk" FOREIGN KEY ("view_receipts_id") REFERENCES "public"."view_receipts"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_view_receipts_id_idx" ON "payload_locked_documents_rels" USING btree ("view_receipts_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "view_receipts" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "view_receipts" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_view_receipts_fk";
  
  DROP INDEX "payload_locked_documents_rels_view_receipts_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "view_receipts_id";`)
}
