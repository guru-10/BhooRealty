ALTER TABLE listings ADD COLUMN cover TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE listings ADD COLUMN price_unit TEXT NOT NULL DEFAULT 'total' CHECK(price_unit IN ('total','sqft'));
--> statement-breakpoint
ALTER TABLE listings ADD COLUMN area_sqft REAL CHECK(area_sqft > 0);
