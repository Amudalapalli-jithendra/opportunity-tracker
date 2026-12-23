PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(trim(name)) > 0)
);

CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id),
    job_title TEXT NOT NULL CHECK(length(trim(job_title)) > 0),
    city TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL CHECK(length(state) = 2),
    status TEXT NOT NULL DEFAULT 'Saved'
        CHECK(status IN ('Saved','Applied','Assessment','Interview','Offer','Rejected','Withdrawn')),
    applied_date TEXT,
    job_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS status_history (
    id INTEGER PRIMARY KEY,
    application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    old_status TEXT,
    new_status TEXT NOT NULL,
    changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_application_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_application_state ON applications(state);
CREATE INDEX IF NOT EXISTS idx_application_company ON applications(company_id);
CREATE INDEX IF NOT EXISTS idx_history_application ON status_history(application_id);
