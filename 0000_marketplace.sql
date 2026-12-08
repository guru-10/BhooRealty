CREATE TABLE accounts (
 id TEXT PRIMARY KEY, identity TEXT UNIQUE, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('super_admin','admin','employee','user','client')),
 assigned_to TEXT REFERENCES accounts(id), target INTEGER NOT NULL DEFAULT 0,
 employee_info TEXT NOT NULL DEFAULT '', opt_in INTEGER NOT NULL DEFAULT 0,
 subscription_until TEXT, admin_enabled INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE UNIQUE INDEX owner_role ON accounts(role) WHERE role='super_admin';
--> statement-breakpoint
CREATE UNIQUE INDEX account_email ON accounts(lower(email)) WHERE email <> '';
--> statement-breakpoint
CREATE TABLE listings (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id), title TEXT NOT NULL,
 city TEXT NOT NULL, area TEXT NOT NULL, type TEXT NOT NULL, price INTEGER NOT NULL,
 description TEXT NOT NULL, pictures TEXT NOT NULL, video TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX listings_owner ON listings(owner,status);
--> statement-breakpoint
CREATE TABLE enquiries (
 id TEXT PRIMARY KEY, buyer TEXT NOT NULL REFERENCES accounts(id),
 property TEXT NOT NULL REFERENCES listings(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 delivery TEXT NOT NULL DEFAULT 'manual', UNIQUE(buyer,property)
);
--> statement-breakpoint
CREATE TABLE settings (
 id INTEGER PRIMARY KEY CHECK(id=1), price INTEGER NOT NULL DEFAULT 1,
 buyer_limit INTEGER NOT NULL DEFAULT 30, client_limit INTEGER NOT NULL DEFAULT 20,
 heading TEXT NOT NULL DEFAULT 'Find a home for a brighter tomorrow.',
 intro TEXT NOT NULL DEFAULT 'Discover villas, apartments and open plots in and around Tirupati.',
 contact TEXT NOT NULL DEFAULT '919014323131', youtube TEXT NOT NULL DEFAULT 'https://www.youtube.com/@bhoorealty'
);
--> statement-breakpoint
CREATE TABLE subscriptions (
 id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), price INTEGER NOT NULL,
 reference TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE UNIQUE INDEX subscription_pending ON subscriptions(account) WHERE status='pending';
