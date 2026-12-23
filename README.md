# Opportunity Tracker

A local full-stack application for organizing job opportunities, tracking progress through hiring stages and analyzing application activity. It is an original portfolio starter project designed to demonstrate TypeScript, React, Python, REST APIs, SQL and relational database design.

**Demo data only:** All employer names and records in `data/sample_applications.csv` and `database/demo.db` are fictional examples, not real job postings. No resume, immigration document, personal contact details or actual application records are included.

## Features

- Add, edit and delete applications; update hiring status directly from the table.
- Search by company, job title or city; filter by US state and hiring stage.
- Sort and paginate a reusable TypeScript interface.
- View live counts of active applications, interviews, offers and opportunities by state.
- Track status changes in a separate audit-history table.
- Export applications as CSV for Excel or Power BI.
- Explore sample SQL analytics and API documentation.
- SQLite data persists locally across server restarts.

## Architecture

```mermaid
flowchart LR
  UI[React + TypeScript] -->|HTTP REST| API[FastAPI / Python]
  API -->|Parameterized SQL| DB[(SQLite)]
  DB --> API
  API --> UI
```

### Database schema

```mermaid
erDiagram
  COMPANIES ||--o{ APPLICATIONS : has
  APPLICATIONS ||--o{ STATUS_HISTORY : records
  COMPANIES {
    integer id PK
    text name UK
  }
  APPLICATIONS {
    integer id PK
    integer company_id FK
    text job_title
    text city
    text state
    text status
    text applied_date
    text job_url
    text notes
    text created_at
    text updated_at
  }
  STATUS_HISTORY {
    integer id PK
    integer application_id FK
    text old_status
    text new_status
    text changed_at
  }
```

## Repository structure

```text
opportunity-tracker/
├── backend/
│   ├── main.py
│   ├── seed.py
│   ├── requirements.txt
│   └── tests/test_api.py
├── database/
│   ├── schema.sql
│   ├── analysis.sql
│   └── demo.db
├── data/sample_applications.csv
├── frontend/
│   ├── src/
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.ts
├── .gitignore
└── README.md
```

## Run locally (Windows)

Prerequisites: Python 3.11+, Node.js 20+, npm and Git.

Extract the ZIP, open the project folder in VS Code and start two terminals.

### Terminal 1 — Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python seed.py
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

If PowerShell blocks activation, use the virtual environment directly:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe seed.py
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

On macOS/Linux, use `source .venv/bin/activate` instead.

### Terminal 2 — Frontend

From the root project directory:

```powershell
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173 to see the application. FastAPI's interactive API documentation is at http://127.0.0.1:8000/docs.

The seed script creates a local writable `database/tracker.db` with 24 sample applications and never overwrites a nonempty database. The included `database/demo.db` is a standalone example that you can open in DB Browser for SQLite or query with Python.

## Run SQL directly

Open a terminal from the project root:

```powershell
python -c "import sqlite3; c=sqlite3.connect('database/demo.db'); print(c.execute('SELECT status, COUNT(*) FROM applications GROUP BY status').fetchall()); c.close()"
```

For joins, aggregations and window-free stage progression analysis, open `database/analysis.sql`. Each query can be run independently in a SQLite client.

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/applications | List, search, filter |
| POST | /api/applications | Create opportunity |
| PUT | /api/applications/:id | Update full record |
| DELETE | /api/applications/:id | Delete record and its history |
| GET | /api/applications/:id/history | Read audit trail |
| GET | /api/summary | Dashboard counts |
| GET | /api/export | Download CSV |

## Tests and build

```powershell
cd backend
python -m unittest discover -s tests -v
```

From the root in another terminal:

```powershell
cd frontend
npm ci
npm run build
```

Tests verify creation, searching, state filters, updates, history, aggregation, export, deletion, and input validation.

## Publish your own repository

Create an empty GitHub repository named `opportunity-tracker`. From the extracted root folder:

```text
git init
git add .
git commit -m "Build opportunity tracker with React and SQLite"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/opportunity-tracker.git
git push -u origin main
```

Replace YOUR_USERNAME with your GitHub username, and authenticate when requested. The local writable database, local virtual environment, dependencies and .env files are ignored. Do not upload personal notes, resumes, EAD images, login credentials or private job application histories.

## Extend the project

- Add responsible CSV import with validation and duplicate detection.
- Add a date-based follow-up reminders view.
- Add a dashboard by role family and weekly application activity.
- Add tests for concurrent edits and accessibility.
- Add authentication and authorization before making any internet-hosted version available.
- Add an optional AI-based job description matching feature (not implemented here).

This project is a local single-user learning application. It has no authentication, automated job scraping, live employer data, or AI model integration. Do not expose the server publicly as-is. To make this your own portfolio project, run it, study the schema and code, extend a feature yourself, and document the changes you personally implemented.
