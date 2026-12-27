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
from productivity import prevent_duplicate, create_calendar_router
from recruiters import create_recruiters_router
from bulk_import import create_import_router
from analytics import create_analytics_router
from resume_match import create_resume_match_router




ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DB = ROOT / "database" / "tracker.db"

STATUS = Literal[
    "Saved",
    "Applied",
    "Assessment",
    "Interview",
    "Offer",
    "Rejected",
    "Withdrawn"
]

STATUSES = (
    "Saved",
    "Applied",
    "Assessment",
    "Interview",
    "Offer",
    "Rejected",
    "Withdrawn"
)

STATES = set(
    "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY "
    "LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND "
    "OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC"
    .split()
)


# Application data validation

class ApplicationInput(BaseModel):

    company: str = Field(min_length=1, max_length=120)

    job_title: str = Field(min_length=1, max_length=160)

    city: str = Field(default="", max_length=100)

    state: str = Field(min_length=2, max_length=2)

    status: STATUS = "Saved"

    applied_date: date | None = None

    job_url: str = Field(default="", max_length=1000)

    notes: str = Field(default="", max_length=3000)

    @field_validator(
        "company",
        "job_title",
        "city",
        "notes",
        "job_url",
        mode="before"
    )
    @classmethod
    def trim(cls, value):

        return (
            value.strip()
            if isinstance(value, str)
            else value
        )

    @field_validator("state", mode="before")
    @classmethod
    def check_state(cls, value):

        if (
            not isinstance(value, str)
            or value.strip().upper() not in STATES
        ):
            raise ValueError(
                "Use a valid US state abbreviation"
            )

        return value.strip().upper()

    @field_validator("job_url")
    @classmethod
    def check_url(cls, value):

        if value:

            parsed = urlsplit(value)

            if (
                parsed.scheme not in ("http", "https")
                or not parsed.netloc
            ):
                raise ValueError(
                    "Use a valid HTTP or HTTPS URL"
                )

        return value


# Initialize database

def initialize(db_path: Path):

    db_path.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    with sqlite3.connect(db_path) as conn:

        conn.executescript(
            (ROOT / "database" / "schema.sql").read_text(
                encoding="utf-8"
            )
        )


# Create FastAPI application

def create_app(db_path: Path | None = None):

    path = db_path or Path(
        os.environ.get(
            "TRACKER_DB",
            str(DEFAULT_DB)
        )
    )

    @asynccontextmanager
    async def lifespan(_: FastAPI):

        initialize(path)

        yield

    api = FastAPI(
        title="Opportunity Tracker API",
        version="2.0",
        lifespan=lifespan
    )

    # Database connection

    @contextmanager
    def connection():

        conn = sqlite3.connect(
            path,
            timeout=10
        )

        conn.row_factory = sqlite3.Row

        conn.execute(
            "PRAGMA foreign_keys = ON"
        )

        try:

            yield conn

            conn.commit()

        except Exception:

            conn.rollback()

            raise

        finally:

            conn.close()

    lookup = """
        SELECT a.*, c.name AS company
        FROM applications a

        JOIN companies c
        ON c.id = a.company_id
    """

    # Retrieve one application

    def get_one(conn, id):

        row = conn.execute(
            lookup + " WHERE a.id = ?",
            (id,)
        ).fetchone()

        if row is None:

            raise HTTPException(
                404,
                "Application not found"
            )

        return dict(row)

    # Create or retrieve company

    def company_id(conn, name):

        conn.execute(
            """
            INSERT INTO companies(name)
            VALUES (?)
            ON CONFLICT(name) DO NOTHING
            """,
            (name,)
        )

        return conn.execute(
            """
            SELECT id
            FROM companies
            WHERE name = ? COLLATE NOCASE
            """,
            (name,)
        ).fetchone()[0]

    # Convert payload into SQL values

    def values(payload):

        data = payload.model_dump(mode="json")

        return tuple(
            data[key]
            for key in (
                "job_title",
                "city",
                "state",
                "status",
                "applied_date",
                "job_url",
                "notes"
            )
        )

    # Retrieve all applications

    @api.get("/api/applications")
    def list_applications(
        search: str = Query("", max_length=200),
        status: STATUS | None = None,
        state: str | None = Query(None, max_length=2)
    ):

        clauses = []
        params = []

        if search.strip():

            term = (
                "%"
                + search.strip().lower()
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_")
                + "%"
            )

            clauses.append(
                """
                (
                    LOWER(c.name) LIKE ? ESCAPE '\\'
                    OR LOWER(a.job_title) LIKE ? ESCAPE '\\'
                    OR LOWER(a.city) LIKE ? ESCAPE '\\'
                )
                """
            )

            params.extend([term] * 3)

        if status:

            clauses.append("a.status = ?")

            params.append(status)

        if state:

            clauses.append("a.state = ?")

            params.append(state.upper())

        sql = lookup

        if clauses:

            sql += " WHERE " + " AND ".join(clauses)

        sql += " ORDER BY a.updated_at DESC, a.id DESC"

        with connection() as conn:

            return [
                dict(row)
                for row in conn.execute(sql, params)
            ]

    # Add application

    @api.post("/api/applications", status_code=201)
    def create_application(payload: ApplicationInput):

        with connection() as conn:

            company = company_id(
                conn,
                payload.company
            )

            # Duplicate application detection

            prevent_duplicate(
                conn,
                company,
                payload
            )

            cursor = conn.execute(
                """
                INSERT INTO applications (
                    company_id,
                    job_title,
                    city,
                    state,
                    status,
                    applied_date,
                    job_url,
                    notes
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (company, *values(payload))
            )

            id = cursor.lastrowid

            conn.execute(
                """
                INSERT INTO status_history (
                    application_id,
                    new_status
                )
                VALUES (?, ?)
                """,
                (id, payload.status)
            )

            return get_one(conn, id)

    # Update application

    @api.put("/api/applications/{id}")
    def update_application(
        id: int,
        payload: ApplicationInput
    ):

        with connection() as conn:

            old = get_one(conn, id)

            company = company_id(
                conn,
                payload.company
            )

            # Check duplicates if job identity changes

            if any(
                old[key] != getattr(payload, key)
                for key in (
                    "company",
                    "job_title",
                    "city",
                    "state",
                    "job_url"
                )
            ):

                prevent_duplicate(
                    conn,
                    company,
                    payload,
                    id
                )

            conn.execute(
                """
                UPDATE applications

                SET company_id = ?,
                    job_title = ?,
                    city = ?,
                    state = ?,
                    status = ?,
                    applied_date = ?,
                    job_url = ?,
                    notes = ?,
                    updated_at = CURRENT_TIMESTAMP

                WHERE id = ?
                """,
                (
                    company,
                    *values(payload),
                    id
                )
            )

            # Save status changes

            if old["status"] != payload.status:

                conn.execute(
                    """
                    INSERT INTO status_history (
                        application_id,
                        old_status,
                        new_status
                    )
                    VALUES (?, ?, ?)
                    """,
                    (
                        id,
                        old["status"],
                        payload.status
                    )
                )

            return get_one(conn, id)

    # Delete application

    @api.delete(
        "/api/applications/{id}",
        status_code=204
    )
    def delete_application(id: int):

        with connection() as conn:

            get_one(conn, id)

            conn.execute(
                """
                DELETE FROM applications
                WHERE id = ?
                """,
                (id,)
            )

        return None

    # Application history

    @api.get("/api/applications/{id}/history")
    def history(id: int):

        with connection() as conn:

            get_one(conn, id)

            return [
                dict(row)
                for row in conn.execute(
                    """
                    SELECT *
                    FROM status_history
                    WHERE application_id = ?
                    ORDER BY id DESC
                    """,
                    (id,)
                )
            ]

    # Dashboard summary

    @api.get("/api/summary")
    def summary():

        with connection() as conn:

            raw = dict(
                conn.execute(
                    """
                    SELECT status, COUNT(*)
                    FROM applications
                    GROUP BY status
                    """
                ).fetchall()
            )

            counts = {
                status: raw.get(status, 0)
                for status in STATUSES
            }

            states = [
                dict(row)
                for row in conn.execute(
                    """
                    SELECT state, COUNT(*) AS count
                    FROM applications

                    GROUP BY state

                    ORDER BY count DESC, state
                    """
                )
            ]

            return {
                "total": sum(counts.values()),

                "by_status": counts,

                "active": sum(
                    counts[status]
                    for status in (
                        "Applied",
                        "Assessment",
                        "Interview"
                    )
                ),

                "by_state": states
            }

    # Export applications to CSV

    @api.get("/api/export")
    def export_csv():

        with connection() as conn:

            rows = conn.execute(
                lookup + " ORDER BY a.id"
            ).fetchall()

        output = io.StringIO()

        fields = [
            "company",
            "job_title",
            "city",
            "state",
            "status",
            "applied_date",
            "job_url",
            "notes"
        ]

        writer = csv.writer(output)

        writer.writerow(fields)

        for row in rows:

            writer.writerow([
                (
                    "'" + str(row[field])
                    if str(row[field]).startswith(
                        ("=", "+", "-", "@", "\t", "\r")
                    )
                    else row[field]
                )
                for field in fields
            ])

        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={
                "Content-Disposition":
                    "attachment; filename=applications.csv"
            }
        )

    # Register Application Files APIs

    api.include_router(
        create_files_router(
            connection,
            get_one
        )
    )

    # Register Calendar APIs

    api.include_router(
        create_import_router(
            ApplicationInput,
            create_application
        )
    )

    api.include_router(
        create_calendar_router(connection)
    )

    api.include_router(
        create_recruiters_router(connection, get_one)
    )


    api.include_router(
        create_import_router(
            ApplicationInput,
            create_application
        )
    )

    api.include_router(
        create_analytics_router(connection)
    )



    api.include_router(
        create_resume_match_router(connection, get_one)
    )
    
    return api


app = create_app()