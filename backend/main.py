"""Local job application tracker: FastAPI + SQLite."""
import csv
import io
import os
import sqlite3
from contextlib import asynccontextmanager, contextmanager
from datetime import date
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit




from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from application_files import create_files_router



ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DB = ROOT / "database" / "tracker.db"
STATUS = Literal["Saved", "Applied", "Assessment", "Interview", "Offer", "Rejected", "Withdrawn"]
STATUSES = ("Saved", "Applied", "Assessment", "Interview", "Offer", "Rejected", "Withdrawn")
STATES = set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split())

class ApplicationInput(BaseModel):
    company: str = Field(min_length=1, max_length=120)
    job_title: str = Field(min_length=1, max_length=160)
    city: str = Field(default="", max_length=100)
    state: str = Field(min_length=2, max_length=2)
    status: STATUS = "Saved"
    applied_date: date | None = None
    job_url: str = Field(default="", max_length=1000)
    notes: str = Field(default="", max_length=3000)

    @field_validator("company", "job_title", "city", "notes", "job_url", mode="before")
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("state", mode="before")
    @classmethod
    def check_state(cls, value):
        if not isinstance(value, str) or value.strip().upper() not in STATES:
            raise ValueError("Use a valid US state abbreviation")
        return value.strip().upper()

    @field_validator("job_url")
    @classmethod
    def check_url(cls, value):
        if value:
            parsed = urlsplit(value)
            if parsed.scheme not in ("http", "https") or not parsed.netloc:
                raise ValueError("Use a valid HTTP or HTTPS URL")
        return value

def initialize(db_path: Path):
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(db_path) as conn:
        conn.executescript((ROOT / "database" / "schema.sql").read_text())

def create_app(db_path: Path | None = None):
    path = db_path or Path(os.environ.get("TRACKER_DB", str(DEFAULT_DB)))

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        initialize(path)
        yield

    api = FastAPI(title="Opportunity Tracker API", version="1.0", lifespan=lifespan)

    @contextmanager
    def connection():
        conn = sqlite3.connect(path, timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    lookup = """SELECT a.*, c.name AS company FROM applications a
                JOIN companies c ON c.id = a.company_id"""

    def get_one(conn, id):
        row = conn.execute(lookup + " WHERE a.id=?", (id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Application not found")
        return dict(row)

    def company_id(conn, name):
        conn.execute("INSERT INTO companies(name) VALUES (?) ON CONFLICT(name) DO NOTHING", (name,))
        return conn.execute("SELECT id FROM companies WHERE name=? COLLATE NOCASE", (name,)).fetchone()[0]

    def values(payload):
        d = payload.model_dump(mode="json")
        return tuple(d[k] for k in ("job_title", "city", "state", "status", "applied_date", "job_url", "notes"))

    @api.get("/api/applications")
    def list_applications(search: str = Query("", max_length=200), status: STATUS | None = None,
                          state: str | None = Query(None, max_length=2)):
        clauses, params = [], []
        if search.strip():
            term = "%" + search.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            clauses.append("(LOWER(c.name) LIKE ? ESCAPE '\\' OR LOWER(a.job_title) LIKE ? ESCAPE '\\' OR LOWER(a.city) LIKE ? ESCAPE '\\')")
            params.extend([term] * 3)
        if status:
            clauses.append("a.status=?")
            params.append(status)
        if state:
            clauses.append("a.state=?")
            params.append(state.upper())
        sql = lookup + (" WHERE " + " AND ".join(clauses) if clauses else "") + " ORDER BY a.updated_at DESC, a.id DESC"
        with connection() as conn:
            return [dict(row) for row in conn.execute(sql, params)]

    @api.post("/api/applications", status_code=201)
    def create_application(payload: ApplicationInput):
        with connection() as conn:
            company = company_id(conn, payload.company)
            cursor = conn.execute("""INSERT INTO applications
                (company_id, job_title, city, state, status, applied_date, job_url, notes)
                VALUES (?,?,?,?,?,?,?,?)""", (company, *values(payload)))
            id = cursor.lastrowid
            conn.execute("INSERT INTO status_history(application_id,new_status) VALUES (?,?)", (id, payload.status))
            return get_one(conn, id)

    @api.put("/api/applications/{id}")
    def update_application(id: int, payload: ApplicationInput):
        with connection() as conn:
            old = get_one(conn, id)
            company = company_id(conn, payload.company)
            conn.execute("""UPDATE applications SET company_id=?, job_title=?, city=?, state=?, status=?,
                 applied_date=?, job_url=?, notes=?, updated_at=CURRENT_TIMESTAMP WHERE id=?""",
                 (company, *values(payload), id))
            if old["status"] != payload.status:
                conn.execute("INSERT INTO status_history(application_id,old_status,new_status) VALUES (?,?,?)",
                             (id, old["status"], payload.status))
            return get_one(conn, id)

    @api.delete("/api/applications/{id}", status_code=204)
    def delete_application(id: int):
        with connection() as conn:
            get_one(conn, id)
            conn.execute("DELETE FROM applications WHERE id=?", (id,))
        return None

    @api.get("/api/applications/{id}/history")
    def history(id: int):
        with connection() as conn:
            get_one(conn, id)
            return [dict(row) for row in conn.execute(
                "SELECT * FROM status_history WHERE application_id=? ORDER BY id DESC", (id,))]

    @api.get("/api/summary")
    def summary():
        with connection() as conn:
            raw = dict(conn.execute("SELECT status, COUNT(*) FROM applications GROUP BY status").fetchall())
            counts = {s: raw.get(s, 0) for s in STATUSES}
            states = [dict(r) for r in conn.execute(
                "SELECT state, COUNT(*) AS count FROM applications GROUP BY state ORDER BY count DESC, state")]
            return {"total": sum(counts.values()), "by_status": counts,
                    "active": sum(counts[s] for s in ("Applied", "Assessment", "Interview")),
                    "by_state": states}

    @api.get("/api/export")
    def export_csv():
        with connection() as conn:
            rows = conn.execute(lookup + " ORDER BY a.id").fetchall()
        output = io.StringIO()
        fields = ["company", "job_title", "city", "state", "status", "applied_date", "job_url", "notes"]
        writer = csv.writer(output)
        writer.writerow(fields)
        for row in rows:
            # Prevent spreadsheet formula injection when a CSV is opened in Excel.
            writer.writerow([("'" + str(row[f]) if str(row[f]).startswith(("=", "+", "-", "@", "\t", "\r")) else row[f]) for f in fields])
        return StreamingResponse(iter([output.getvalue()]), media_type="text/csv",
                                 headers={"Content-Disposition": "attachment; filename=applications.csv"})

        api.include_router(
        create_files_router(connection, get_one)
    )

    api.include_router(
        create_files_router(connection, get_one)
    )

    return api

app = create_app()
