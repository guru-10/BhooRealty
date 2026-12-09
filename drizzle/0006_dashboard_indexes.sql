CREATE INDEX IF NOT EXISTS accounts_dashboard_role_name ON accounts(role, name COLLATE NOCASE, id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS accounts_dashboard_name ON accounts(name COLLATE NOCASE, id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS listings_dashboard_recent ON listings(created_at DESC, id DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS enquiries_dashboard_recent ON enquiries(created_at DESC, id DESC);
