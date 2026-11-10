CREATE TYPE "public"."category" AS ENUM('varonil', 'femenil', 'mixto', 'veteranos', 'infantil', 'juvenil', 'libre');--> statement-breakpoint
CREATE TYPE "public"."event_type" AS ENUM('gol', 'autogol', 'penal', 'amarilla', 'roja', 'azul', 'cambio', 'mvp');--> statement-breakpoint
CREATE TYPE "public"."foot" AS ENUM('derecha', 'izquierda', 'ambas');--> statement-breakpoint
CREATE TYPE "public"."match_period" AS ENUM('previo', '1T', 'MT', '2T', 'TE', 'penales', 'fin');--> statement-breakpoint
CREATE TYPE "public"."match_status" AS ENUM('programado', 'reprogramado', 'en_vivo', 'medio_tiempo', 'finalizado', 'validado', 'suspendido', 'cancelado', 'forfeit');--> statement-breakpoint
CREATE TYPE "public"."modality" AS ENUM('5v5', '6v6', '7v7', '9v9', '11v11');--> statement-breakpoint
CREATE TYPE "public"."notification_kind" AS ENUM('partido', 'aviso', 'resultado');--> statement-breakpoint
CREATE TYPE "public"."otp_purpose" AS ENUM('login', 'reset');--> statement-breakpoint
CREATE TYPE "public"."package" AS ENUM('basico', 'pro', 'premium');--> statement-breakpoint
CREATE TYPE "public"."payment_concept" AS ENUM('inscripcion', 'arbitraje', 'multa', 'otro');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('efectivo', 'transferencia', 'tarjeta', 'en_linea');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('pendiente', 'pagado', 'vencido', 'cancelado');--> statement-breakpoint
CREATE TYPE "public"."phase" AS ENUM('regular', 'octavos', 'cuartos', 'semi', 'tercer_lugar', 'final');--> statement-breakpoint
CREATE TYPE "public"."player_status" AS ENUM('pendiente', 'activo', 'suspendido', 'lesionado', 'baja');--> statement-breakpoint
CREATE TYPE "public"."position" AS ENUM('POR', 'DEF', 'MED', 'DEL');--> statement-breakpoint
CREATE TYPE "public"."referee_role" AS ENUM('central', 'asistente');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('admin', 'arbitro', 'asistente', 'dt', 'delegado', 'jugador', 'soporte');--> statement-breakpoint
CREATE TYPE "public"."sanction_kind" AS ENUM('roja', 'doble_amarilla', 'amarillas', 'manual');--> statement-breakpoint
CREATE TYPE "public"."season_status" AS ENUM('borrador', 'inscripciones', 'calendario_borrador', 'en_curso', 'liguilla', 'cerrada');--> statement-breakpoint
CREATE TYPE "public"."season_team_status" AS ENUM('inscrito', 'lista_espera', 'baja');--> statement-breakpoint
CREATE TYPE "public"."staff_role" AS ENUM('dt', 'delegado');--> statement-breakpoint
CREATE TYPE "public"."surface" AS ENUM('sintetico', 'natural', 'cemento', 'duela');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" uuid,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"action" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"key" text NOT NULL,
	"mime" text NOT NULL,
	"bytes" integer NOT NULL,
	"width" smallint,
	"height" smallint,
	"uploaded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "files_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "instance_config" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"name" text NOT NULL,
	"short" text NOT NULL,
	"color" text NOT NULL,
	"logo_file_id" uuid,
	"city" text DEFAULT '' NOT NULL,
	"contact_email" text,
	"contact_phone" text,
	"timezone" text DEFAULT 'America/Monterrey' NOT NULL,
	"currency" text DEFAULT 'MXN' NOT NULL,
	"package" "package" DEFAULT 'pro' NOT NULL,
	"modules" jsonb NOT NULL,
	"fees" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instance_config_single_row" CHECK ("instance_config"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "notification_kind" NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"href" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "otp_codes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" "otp_purpose" NOT NULL,
	"code_hash" text NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"active_role" "role" NOT NULL,
	"user_agent" text,
	"ip" text,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" uuid NOT NULL,
	"role" "role" NOT NULL,
	"granted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_roles_user_id_role_pk" PRIMARY KEY("user_id","role"),
	CONSTRAINT "user_roles_instance_only" CHECK ("user_roles"."role" in ('admin', 'arbitro', 'asistente', 'soporte'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"password_hash" text NOT NULL,
	"photo_file_id" uuid,
	"active" boolean DEFAULT true NOT NULL,
	"prefs" jsonb DEFAULT '{"whatsapp":true,"email":true,"push":false}'::jsonb NOT NULL,
	"failed_logins" smallint DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "field_blocks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"field_id" uuid NOT NULL,
	"date" date NOT NULL,
	"reason" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "field_blocks_field_date_unique" UNIQUE("field_id","date")
);
--> statement-breakpoint
CREATE TABLE "field_photos" (
	"field_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "field_photos_field_id_file_id_pk" PRIMARY KEY("field_id","file_id")
);
--> statement-breakpoint
CREATE TABLE "fields" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"venue_id" uuid NOT NULL,
	"name" text NOT NULL,
	"surface" "surface" NOT NULL,
	"modalities" "modality"[] NOT NULL,
	"lights" boolean DEFAULT false NOT NULL,
	"roofed" boolean DEFAULT false NOT NULL,
	"length_m" smallint,
	"width_m" smallint,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fields_venue_name_unique" UNIQUE("venue_id","name"),
	CONSTRAINT "fields_modalities_not_empty" CHECK (cardinality("fields"."modalities") > 0)
);
--> statement-breakpoint
CREATE TABLE "invites" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"contact" text NOT NULL,
	"role" "role" NOT NULL,
	"team_id" uuid,
	"player_id" uuid,
	"created_by" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"used_by" uuid,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invites_team_required" CHECK ("invites"."role" not in ('dt', 'delegado', 'jugador') or "invites"."team_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "leagues" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"modality" "modality" NOT NULL,
	"category" "category" NOT NULL,
	"description" text,
	"logo_file_id" uuid,
	"venue_id" uuid,
	"relegates_to" uuid,
	"rules" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leagues_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "lineups" (
	"match_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"season_team_id" uuid NOT NULL,
	"number" smallint NOT NULL,
	"starter" boolean DEFAULT false NOT NULL,
	"checked_in" boolean DEFAULT false NOT NULL,
	"checked_in_at" timestamp with time zone,
	"formation" text,
	CONSTRAINT "lineups_match_id_player_id_pk" PRIMARY KEY("match_id","player_id")
);
--> statement-breakpoint
CREATE TABLE "match_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"match_id" uuid NOT NULL,
	"type" "event_type" NOT NULL,
	"minute" smallint,
	"season_team_id" uuid NOT NULL,
	"player_id" uuid,
	"related_player_id" uuid,
	"created_by" uuid,
	"sync_id" uuid,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_events_sync_id_unique" UNIQUE("sync_id"),
	CONSTRAINT "match_events_minute" CHECK ("match_events"."minute" is null or "match_events"."minute" between 0 and 200),
	CONSTRAINT "match_events_player_required" CHECK ("match_events"."type" = 'mvp' or "match_events"."player_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "match_referees" (
	"match_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "referee_role" DEFAULT 'central' NOT NULL,
	CONSTRAINT "match_referees_match_id_user_id_pk" PRIMARY KEY("match_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"season_id" uuid NOT NULL,
	"round_id" uuid NOT NULL,
	"series_id" uuid,
	"series_game" smallint,
	"home_id" uuid NOT NULL,
	"away_id" uuid NOT NULL,
	"field_id" uuid,
	"starts_at" timestamp with time zone,
	"status" "match_status" DEFAULT 'programado' NOT NULL,
	"period" "match_period" DEFAULT 'previo' NOT NULL,
	"period_started_at" timestamp with time zone,
	"home_goals" smallint DEFAULT 0 NOT NULL,
	"away_goals" smallint DEFAULT 0 NOT NULL,
	"home_pens" smallint,
	"away_pens" smallint,
	"forfeit_by" uuid,
	"notes" text,
	"signed_at" timestamp with time zone,
	"signed_by" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "matches_distinct_teams" CHECK ("matches"."home_id" <> "matches"."away_id"),
	CONSTRAINT "matches_forfeit_team" CHECK ("matches"."forfeit_by" is null or "matches"."forfeit_by" in ("matches"."home_id", "matches"."away_id"))
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"season_team_id" uuid NOT NULL,
	"concept" "payment_concept" NOT NULL,
	"description" text NOT NULL,
	"amount" integer NOT NULL,
	"status" "payment_status" DEFAULT 'pendiente' NOT NULL,
	"due_date" date,
	"method" "payment_method",
	"paid_at" timestamp with time zone,
	"received_by" uuid,
	"match_id" uuid,
	"sanction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_amount_positive" CHECK ("payments"."amount" > 0),
	CONSTRAINT "payments_paid_consistency" CHECK (("payments"."status" = 'pagado') = ("payments"."paid_at" is not null and "payments"."method" is not null))
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid,
	"name" text NOT NULL,
	"nickname" text,
	"birth_date" date,
	"position" "position",
	"foot" "foot",
	"photo_file_id" uuid,
	"id_document_file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "players_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "playoff_series" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"season_id" uuid NOT NULL,
	"phase" "phase" NOT NULL,
	"slot" smallint NOT NULL,
	"better_id" uuid NOT NULL,
	"worse_id" uuid NOT NULL,
	"winner_id" uuid,
	CONSTRAINT "playoff_series_slot_unique" UNIQUE("season_id","phase","slot"),
	CONSTRAINT "playoff_series_distinct" CHECK ("playoff_series"."better_id" <> "playoff_series"."worse_id")
);
--> statement-breakpoint
CREATE TABLE "rosters" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"season_team_id" uuid NOT NULL,
	"season_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"number" smallint NOT NULL,
	"position" "position",
	"status" "player_status" DEFAULT 'pendiente' NOT NULL,
	"captain" boolean DEFAULT false NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone,
	"validated_by" uuid,
	"validated_at" timestamp with time zone,
	CONSTRAINT "rosters_number_range" CHECK ("rosters"."number" between 0 and 99)
);
--> statement-breakpoint
CREATE TABLE "rounds" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"season_id" uuid NOT NULL,
	"number" smallint NOT NULL,
	"phase" "phase" DEFAULT 'regular' NOT NULL,
	"bye_season_team_id" uuid,
	CONSTRAINT "rounds_season_number_unique" UNIQUE("season_id","number")
);
--> statement-breakpoint
CREATE TABLE "sanctions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"season_id" uuid NOT NULL,
	"player_id" uuid,
	"season_team_id" uuid NOT NULL,
	"kind" "sanction_kind" NOT NULL,
	"games" smallint NOT NULL,
	"remaining" smallint NOT NULL,
	"reason" text NOT NULL,
	"origin_match_id" uuid,
	"created_by" uuid,
	"lifted_by" uuid,
	"lifted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sanctions_games" CHECK ("sanctions"."games" >= 1 and "sanctions"."remaining" between 0 and "sanctions"."games")
);
--> statement-breakpoint
CREATE TABLE "season_day_fields" (
	"season_day_id" uuid NOT NULL,
	"field_id" uuid NOT NULL,
	CONSTRAINT "season_day_fields_season_day_id_field_id_pk" PRIMARY KEY("season_day_id","field_id")
);
--> statement-breakpoint
CREATE TABLE "season_days" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"season_id" uuid NOT NULL,
	"weekday" smallint NOT NULL,
	"first_time" time NOT NULL,
	"slot_minutes" smallint NOT NULL,
	"slots" smallint NOT NULL,
	CONSTRAINT "season_days_weekday" CHECK ("season_days"."weekday" between 0 and 6),
	CONSTRAINT "season_days_slots" CHECK ("season_days"."slots" between 1 and 16 and "season_days"."slot_minutes" between 20 and 240)
);
--> statement-breakpoint
CREATE TABLE "season_excluded_dates" (
	"season_id" uuid NOT NULL,
	"date" date NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	CONSTRAINT "season_excluded_dates_season_id_date_pk" PRIMARY KEY("season_id","date")
);
--> statement-breakpoint
CREATE TABLE "season_teams" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"season_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"status" "season_team_status" DEFAULT 'inscrito' NOT NULL,
	"display_name" text,
	"forfeits" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "season_teams_season_team_unique" UNIQUE("season_id","team_id"),
	CONSTRAINT "season_teams_id_season_unique" UNIQUE("id","season_id")
);
--> statement-breakpoint
CREATE TABLE "seasons" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"league_id" uuid NOT NULL,
	"name" text NOT NULL,
	"status" "season_status" DEFAULT 'borrador' NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"config" jsonb NOT NULL,
	"champion_id" uuid,
	"runner_up_id" uuid,
	"third_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seasons_league_name_unique" UNIQUE("league_id","name")
);
--> statement-breakpoint
CREATE TABLE "standings_snapshots" (
	"season_id" uuid NOT NULL,
	"round" smallint NOT NULL,
	"rows" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "standings_snapshots_season_id_round_pk" PRIMARY KEY("season_id","round")
);
--> statement-breakpoint
CREATE TABLE "table_adjustments" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"season_id" uuid NOT NULL,
	"season_team_id" uuid NOT NULL,
	"points" smallint NOT NULL,
	"reason" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_staff" (
	"team_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "staff_role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_staff_team_id_user_id_pk" PRIMARY KEY("team_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"short" text NOT NULL,
	"primary_color" text NOT NULL,
	"secondary_color" text NOT NULL,
	"away_primary_color" text,
	"away_secondary_color" text,
	"crest_file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "venue_photos" (
	"venue_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "venue_photos_venue_id_file_id_pk" PRIMARY KEY("venue_id","file_id")
);
--> statement-breakpoint
CREATE TABLE "venues" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"address" text NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"phone" text,
	"hours" text DEFAULT '' NOT NULL,
	"services" text[] DEFAULT '{}'::text[] NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "venues_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instance_config" ADD CONSTRAINT "instance_config_logo_file_id_files_id_fk" FOREIGN KEY ("logo_file_id") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD CONSTRAINT "otp_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_photo_file_id_files_id_fk" FOREIGN KEY ("photo_file_id") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_blocks" ADD CONSTRAINT "field_blocks_field_id_fields_id_fk" FOREIGN KEY ("field_id") REFERENCES "public"."fields"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_blocks" ADD CONSTRAINT "field_blocks_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_photos" ADD CONSTRAINT "field_photos_field_id_fields_id_fk" FOREIGN KEY ("field_id") REFERENCES "public"."fields"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_photos" ADD CONSTRAINT "field_photos_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fields" ADD CONSTRAINT "fields_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_used_by_users_id_fk" FOREIGN KEY ("used_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leagues" ADD CONSTRAINT "leagues_logo_file_id_files_id_fk" FOREIGN KEY ("logo_file_id") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leagues" ADD CONSTRAINT "leagues_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leagues" ADD CONSTRAINT "leagues_relegates_to_leagues_id_fk" FOREIGN KEY ("relegates_to") REFERENCES "public"."leagues"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineups" ADD CONSTRAINT "lineups_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineups" ADD CONSTRAINT "lineups_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineups" ADD CONSTRAINT "lineups_season_team_id_season_teams_id_fk" FOREIGN KEY ("season_team_id") REFERENCES "public"."season_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_events" ADD CONSTRAINT "match_events_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_events" ADD CONSTRAINT "match_events_season_team_id_season_teams_id_fk" FOREIGN KEY ("season_team_id") REFERENCES "public"."season_teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_events" ADD CONSTRAINT "match_events_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_events" ADD CONSTRAINT "match_events_related_player_id_players_id_fk" FOREIGN KEY ("related_player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_events" ADD CONSTRAINT "match_events_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_events" ADD CONSTRAINT "match_events_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_referees" ADD CONSTRAINT "match_referees_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_referees" ADD CONSTRAINT "match_referees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_round_id_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_series_id_playoff_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."playoff_series"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_field_id_fields_id_fk" FOREIGN KEY ("field_id") REFERENCES "public"."fields"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_signed_by_users_id_fk" FOREIGN KEY ("signed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_home_fk" FOREIGN KEY ("home_id","season_id") REFERENCES "public"."season_teams"("id","season_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_away_fk" FOREIGN KEY ("away_id","season_id") REFERENCES "public"."season_teams"("id","season_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_season_team_id_season_teams_id_fk" FOREIGN KEY ("season_team_id") REFERENCES "public"."season_teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_received_by_users_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_sanction_id_sanctions_id_fk" FOREIGN KEY ("sanction_id") REFERENCES "public"."sanctions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_photo_file_id_files_id_fk" FOREIGN KEY ("photo_file_id") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_id_document_file_id_files_id_fk" FOREIGN KEY ("id_document_file_id") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playoff_series" ADD CONSTRAINT "playoff_series_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playoff_series" ADD CONSTRAINT "playoff_series_better_id_season_teams_id_fk" FOREIGN KEY ("better_id") REFERENCES "public"."season_teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playoff_series" ADD CONSTRAINT "playoff_series_worse_id_season_teams_id_fk" FOREIGN KEY ("worse_id") REFERENCES "public"."season_teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playoff_series" ADD CONSTRAINT "playoff_series_winner_id_season_teams_id_fk" FOREIGN KEY ("winner_id") REFERENCES "public"."season_teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rosters" ADD CONSTRAINT "rosters_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rosters" ADD CONSTRAINT "rosters_validated_by_users_id_fk" FOREIGN KEY ("validated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rosters" ADD CONSTRAINT "rosters_season_team_fk" FOREIGN KEY ("season_team_id","season_id") REFERENCES "public"."season_teams"("id","season_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_bye_season_team_id_season_teams_id_fk" FOREIGN KEY ("bye_season_team_id") REFERENCES "public"."season_teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanctions" ADD CONSTRAINT "sanctions_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanctions" ADD CONSTRAINT "sanctions_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanctions" ADD CONSTRAINT "sanctions_season_team_id_season_teams_id_fk" FOREIGN KEY ("season_team_id") REFERENCES "public"."season_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanctions" ADD CONSTRAINT "sanctions_origin_match_id_matches_id_fk" FOREIGN KEY ("origin_match_id") REFERENCES "public"."matches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanctions" ADD CONSTRAINT "sanctions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanctions" ADD CONSTRAINT "sanctions_lifted_by_users_id_fk" FOREIGN KEY ("lifted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_day_fields" ADD CONSTRAINT "season_day_fields_season_day_id_season_days_id_fk" FOREIGN KEY ("season_day_id") REFERENCES "public"."season_days"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_day_fields" ADD CONSTRAINT "season_day_fields_field_id_fields_id_fk" FOREIGN KEY ("field_id") REFERENCES "public"."fields"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_days" ADD CONSTRAINT "season_days_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_excluded_dates" ADD CONSTRAINT "season_excluded_dates_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_teams" ADD CONSTRAINT "season_teams_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_teams" ADD CONSTRAINT "season_teams_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_champion_id_season_teams_id_fk" FOREIGN KEY ("champion_id") REFERENCES "public"."season_teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_runner_up_id_season_teams_id_fk" FOREIGN KEY ("runner_up_id") REFERENCES "public"."season_teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_third_id_season_teams_id_fk" FOREIGN KEY ("third_id") REFERENCES "public"."season_teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standings_snapshots" ADD CONSTRAINT "standings_snapshots_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_adjustments" ADD CONSTRAINT "table_adjustments_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_adjustments" ADD CONSTRAINT "table_adjustments_season_team_id_season_teams_id_fk" FOREIGN KEY ("season_team_id") REFERENCES "public"."season_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_adjustments" ADD CONSTRAINT "table_adjustments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_staff" ADD CONSTRAINT "team_staff_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_staff" ADD CONSTRAINT "team_staff_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_crest_file_id_files_id_fk" FOREIGN KEY ("crest_file_id") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue_photos" ADD CONSTRAINT "venue_photos_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue_photos" ADD CONSTRAINT "venue_photos_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_entity_idx" ON "audit_log" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE INDEX "audit_created_idx" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "notifications_user_unread_idx" ON "notifications" USING btree ("user_id","created_at") WHERE "notifications"."read_at" is null;--> statement-breakpoint
CREATE INDEX "otp_user_idx" ON "otp_codes" USING btree ("user_id","purpose");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "users_phone_unique" ON "users" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "lineups_player_idx" ON "lineups" USING btree ("player_id") WHERE "lineups"."checked_in";--> statement-breakpoint
CREATE INDEX "match_events_match_idx" ON "match_events" USING btree ("match_id") WHERE "match_events"."voided_at" is null;--> statement-breakpoint
CREATE INDEX "match_events_player_idx" ON "match_events" USING btree ("player_id","type") WHERE "match_events"."voided_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "match_referees_one_central" ON "match_referees" USING btree ("match_id") WHERE "match_referees"."role" = 'central';--> statement-breakpoint
CREATE UNIQUE INDEX "matches_field_slot_unique" ON "matches" USING btree ("field_id","starts_at") WHERE "matches"."status" not in ('cancelado', 'suspendido') and "matches"."field_id" is not null and "matches"."starts_at" is not null;--> statement-breakpoint
CREATE INDEX "matches_season_idx" ON "matches" USING btree ("season_id","round_id");--> statement-breakpoint
CREATE INDEX "matches_starts_idx" ON "matches" USING btree ("starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_referee_fee_unique" ON "payments" USING btree ("season_team_id","match_id") WHERE "payments"."concept" = 'arbitraje';--> statement-breakpoint
CREATE INDEX "payments_team_idx" ON "payments" USING btree ("season_team_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "rosters_one_team_per_season" ON "rosters" USING btree ("player_id","season_id") WHERE "rosters"."left_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "rosters_number_per_team" ON "rosters" USING btree ("season_team_id","number") WHERE "rosters"."left_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "rosters_one_captain" ON "rosters" USING btree ("season_team_id") WHERE "rosters"."captain" and "rosters"."left_at" is null;--> statement-breakpoint
CREATE INDEX "sanctions_active_idx" ON "sanctions" USING btree ("season_id","player_id") WHERE "sanctions"."remaining" > 0 and "sanctions"."lifted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "seasons_one_open_per_league" ON "seasons" USING btree ("league_id") WHERE "seasons"."status" <> 'cerrada';--> statement-breakpoint
CREATE UNIQUE INDEX "team_staff_one_dt" ON "team_staff" USING btree ("team_id") WHERE "team_staff"."role" = 'dt';