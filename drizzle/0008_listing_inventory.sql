ALTER TABLE listings ADD COLUMN price_onwards INTEGER NOT NULL DEFAULT 0 CHECK (price_onwards IN (0,1));
--> statement-breakpoint
ALTER TABLE listings ADD COLUMN units TEXT NOT NULL DEFAULT '[]';
