CREATE TABLE "ro_daily" (
	"id" serial PRIMARY KEY NOT NULL,
	"station_id" integer NOT NULL,
	"day" date NOT NULL,
	"parameter" varchar(12) NOT NULL,
	"value" real NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ro_stations" (
	"id" serial PRIMARY KEY NOT NULL,
	"openaq_id" integer NOT NULL,
	"name" varchar(80) NOT NULL,
	"city" varchar(30) NOT NULL,
	"type" varchar(10) NOT NULL,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ro_stations_openaq_id_unique" UNIQUE("openaq_id")
);
--> statement-breakpoint
ALTER TABLE "ro_daily" ADD CONSTRAINT "ro_daily_station_id_ro_stations_id_fk" FOREIGN KEY ("station_id") REFERENCES "public"."ro_stations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ro_daily_station_param_day_idx" ON "ro_daily" USING btree ("station_id","parameter","day");--> statement-breakpoint
CREATE INDEX "ro_daily_param_day_idx" ON "ro_daily" USING btree ("parameter","day");