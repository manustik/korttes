CREATE TABLE "workers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auth_user_id" uuid NOT NULL,
	"uid" text NOT NULL,
	"name" text,
	"photo_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workers_auth_user_id_unique" UNIQUE("auth_user_id"),
	CONSTRAINT "workers_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "worker_invite_code" text;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "worker_id" uuid;--> statement-breakpoint
ALTER TABLE "stylists" ADD CONSTRAINT "stylists_worker_id_workers_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."workers"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workers" ENABLE ROW LEVEL SECURITY;
