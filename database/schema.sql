PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE
);

CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id),
    job_title TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Saved'
        CHECK(status IN (
            'Saved',
            'Applied',
            'Assessment',
            'Interview',
            'Offer',
            'Rejected',
            'Withdrawn'
        )),
    applied_date TEXT,
    job_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS status_history (
    id INTEGER PRIMARY KEY,
    application_id INTEGER NOT NULL
        REFERENCES applications(id) ON DELETE CASCADE,
    old_status TEXT,
    new_status TEXT NOT NULL,
    changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS application_details (
    application_id INTEGER PRIMARY KEY
        REFERENCES applications(id) ON DELETE CASCADE,
    job_id TEXT NOT NULL DEFAULT '',
    job_description TEXT NOT NULL DEFAULT '',
    salary TEXT NOT NULL DEFAULT '',
    work_model TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    recruiter_name TEXT NOT NULL DEFAULT '',
    recruiter_email TEXT NOT NULL DEFAULT '',
    interview_at TEXT NOT NULL DEFAULT '',
    follow_up_date TEXT NOT NULL DEFAULT '',
    interview_notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS application_cv (
    application_id INTEGER PRIMARY KEY
        REFERENCES applications(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    content BLOB NOT NULL,
    uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_application_status
    ON applications(status);

CREATE INDEX IF NOT EXISTS idx_application_state
    ON applications(state);

CREATE INDEX IF NOT EXISTS idx_application_company
    ON applications(company_id);

CREATE INDEX IF NOT EXISTS idx_history_application
    ON status_history(application_id);

CREATE INDEX IF NOT EXISTS idx_application_details_application
    ON application_details(application_id);