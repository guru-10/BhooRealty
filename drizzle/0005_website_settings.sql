ALTER TABLE settings ADD COLUMN website_copy TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE settings ADD COLUMN budget_options TEXT NOT NULL DEFAULT '[3000000,5000000,7500000,10000000,20000000]';
--> statement-breakpoint
ALTER TABLE settings ADD COLUMN landing_video TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE website_locations (
 city TEXT NOT NULL COLLATE NOCASE,
 area TEXT NOT NULL DEFAULT '' COLLATE NOCASE,
 PRIMARY KEY (city, area)
);
