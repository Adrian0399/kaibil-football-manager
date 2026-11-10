ALTER TABLE "files" ADD COLUMN "purpose" text NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "public" boolean DEFAULT true NOT NULL;