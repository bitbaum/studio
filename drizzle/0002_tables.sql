CREATE TABLE "tables" (
	"id" text PRIMARY KEY NOT NULL,
	"host_user_id" text NOT NULL,
	"question_key" text,
	"question" text,
	"tone" text NOT NULL,
	"locale" text NOT NULL,
	"seats" integer NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"cuts" jsonb,
	"care" boolean DEFAULT false NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"cutting_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "table_seats" (
	"table_id" text NOT NULL,
	"number" integer NOT NULL,
	"name" text NOT NULL,
	"key_hash" text NOT NULL,
	"user_id" text,
	"audio" "bytea",
	"heard" jsonb,
	"words" jsonb,
	"favourite" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "table_seats_table_id_number_pk" PRIMARY KEY("table_id","number")
);
--> statement-breakpoint
ALTER TABLE "tables" ADD CONSTRAINT "tables_host_user_id_users_id_fk" FOREIGN KEY ("host_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_seats" ADD CONSTRAINT "table_seats_table_id_tables_id_fk" FOREIGN KEY ("table_id") REFERENCES "public"."tables"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_seats" ADD CONSTRAINT "table_seats_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tables_host_idx" ON "tables" USING btree ("host_user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "table_seats_key_idx" ON "table_seats" USING btree ("table_id","key_hash");--> statement-breakpoint
CREATE INDEX "table_seats_user_idx" ON "table_seats" USING btree ("user_id");