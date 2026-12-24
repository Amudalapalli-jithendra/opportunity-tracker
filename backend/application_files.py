import io
import zipfile

from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field


class ApplicationDetails(BaseModel):
    job_id: str = Field(default="", max_length=150)
    job_description: str = Field(default="", max_length=60000)
    salary: str = Field(default="", max_length=150)
    work_model: str = Field(default="", max_length=150)
    source: str = Field(default="", max_length=300)
    recruiter_name: str = Field(default="", max_length=200)
    recruiter_email: str = Field(default="", max_length=254)
    interview_at: str = Field(default="", max_length=32)
    follow_up_date: str = Field(default="", max_length=10)
    interview_notes: str = Field(default="", max_length=30000)


def create_files_router(connection, get_one):

    router = APIRouter()
    fields = tuple(ApplicationDetails.model_fields)

    def get_record(conn, id):
        application = get_one(conn, id)

        details = conn.execute(
            """
            SELECT * FROM application_details
            WHERE application_id = ?
            """,
            (id,)
        ).fetchone()

        cv = conn.execute(
            """
            SELECT filename, length(content) AS size
            FROM application_cv
            WHERE application_id = ?
            """,
            (id,)
        ).fetchone()

        return {
            "application": application,
            "details": (
                {field: details[field] for field in fields}
                if details
                else ApplicationDetails().model_dump()
            ),
            "cv": dict(cv) if cv else None
        }

    @router.get("/api/applications/{id}/details")
    def get_details(id: int):
        with connection() as conn:
            return get_record(conn, id)

    @router.put("/api/applications/{id}/details")
    def save_details(id: int, data: ApplicationDetails):

        with connection() as conn:
            get_one(conn, id)

            columns = ", ".join(fields)
            placeholders = ", ".join("?" for _ in fields)
            updates = ", ".join(
                f"{field}=excluded.{field}"
                for field in fields
            )

            conn.execute(
                f"""
                INSERT INTO application_details
                (application_id, {columns})
                VALUES (?, {placeholders})
                ON CONFLICT(application_id)
                DO UPDATE SET {updates}
                """,
                (id, *(getattr(data, field) for field in fields))
            )

            return get_record(conn, id)

    @router.put("/api/applications/{id}/cv")
    async def upload_cv(
        id: int,
        request: Request,
        filename: str
    ):
        if (
            not filename
            or len(filename) > 180
            or any(
                ord(c) < 32 or c in "/\\:"
                for c in filename
            )
        ):
            raise HTTPException(400, "Invalid filename")

        extension = Path(filename).suffix.lower()

        if extension not in [".pdf", ".docx"]:
            raise HTTPException(
                415, "Only PDF and DOCX files are allowed"
            )

        content = bytearray()

        async for chunk in request.stream():
            if len(content) + len(chunk) > 10 * 1024 * 1024:
                raise HTTPException(
                    413, "Maximum file size is 10 MB"
                )

            content.extend(chunk)

        if extension == ".pdf":
            if not content.startswith(b"%PDF-"):
                raise HTTPException(415, "Invalid PDF file")

            mime_type = "application/pdf"

        else:
            try:
                with zipfile.ZipFile(io.BytesIO(content)) as doc:
                    required = {
                        "[Content_Types].xml",
                        "word/document.xml"
                    }

                    if not required.issubset(doc.namelist()):
                        raise ValueError()

            except (zipfile.BadZipFile, ValueError):
                raise HTTPException(415, "Invalid DOCX file")

            mime_type = (
                "application/vnd.openxmlformats-officedocument"
                ".wordprocessingml.document"
            )

        with connection() as conn:
            get_one(conn, id)

            conn.execute(
                """
                INSERT INTO application_cv
                (application_id, filename, mime_type, content)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(application_id)
                DO UPDATE SET
                    filename = excluded.filename,
                    mime_type = excluded.mime_type,
                    content = excluded.content,
                    uploaded_at = CURRENT_TIMESTAMP
                """,
                (id, filename, mime_type, bytes(content))
            )

            return get_record(conn, id)

    @router.get("/api/applications/{id}/cv")
    def download_cv(id: int):

        with connection() as conn:
            get_one(conn, id)

            cv = conn.execute(
                """
                SELECT * FROM application_cv
                WHERE application_id = ?
                """,
                (id,)
            ).fetchone()

            if not cv:
                raise HTTPException(404, "Resume not found")

            return Response(
                content=cv["content"],
                media_type=cv["mime_type"],
                headers={
                    "Content-Disposition":
                        "attachment; filename*=UTF-8''"
                        + quote(cv["filename"], safe=""),
                    "X-Content-Type-Options": "nosniff",
                    "Cache-Control": "no-store"
                }
            )

    @router.delete(
        "/api/applications/{id}/cv",
        status_code=204
    )
    def delete_cv(id: int):

        with connection() as conn:
            get_one(conn, id)

            conn.execute(
                """
                DELETE FROM application_cv
                WHERE application_id = ?
                """,
                (id,)
            )

    return router