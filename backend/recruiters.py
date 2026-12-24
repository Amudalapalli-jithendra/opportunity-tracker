from datetime import date

from fastapi import APIRouter
from pydantic import BaseModel, Field, field_validator


class RecruiterInput(BaseModel):

    recruiter_name: str = Field(
        default="",
        max_length=200
    )

    recruiter_email: str = Field(
        default="",
        max_length=254
    )

    follow_up_date: date | None = None

    @field_validator(
        "recruiter_name",
        "recruiter_email",
        mode="before"
    )
    @classmethod
    def trim(cls, value):

        return value.strip() if isinstance(value, str) else value

    @field_validator("recruiter_email")
    @classmethod
    def check_email(cls, value):

        if value and (
            value.count("@") != 1
            or not all(value.split("@"))
            or any(char.isspace() for char in value)
        ):

            raise ValueError("Enter a valid recruiter email")

        return value


def create_recruiters_router(connection, get_one):

    router = APIRouter()

    lookup = """
        SELECT
            a.id AS application_id,
            c.name AS company,
            a.job_title,
            a.status,

            COALESCE(d.recruiter_name, '')
                AS recruiter_name,

            COALESCE(d.recruiter_email, '')
                AS recruiter_email,

            COALESCE(d.follow_up_date, '')
                AS follow_up_date

        FROM applications a

        JOIN companies c
        ON c.id = a.company_id

        LEFT JOIN application_details d
        ON d.application_id = a.id
    """

    @router.get("/api/recruiters")
    def list_recruiters():

        with connection() as conn:

            return [
                dict(row)
                for row in conn.execute(
                    lookup + " ORDER BY c.name, a.job_title"
                )
            ]

    @router.put("/api/recruiters/{id}")
    def save_recruiter(
        id: int,
        data: RecruiterInput
    ):

        with connection() as conn:

            get_one(conn, id)

            conn.execute(
                """
                INSERT INTO application_details (
                    application_id,
                    recruiter_name,
                    recruiter_email,
                    follow_up_date
                )
                VALUES (?, ?, ?, ?)

                ON CONFLICT(application_id)
                DO UPDATE SET

                    recruiter_name = excluded.recruiter_name,

                    recruiter_email = excluded.recruiter_email,

                    follow_up_date = excluded.follow_up_date
                """,
                (
                    id,
                    data.recruiter_name,
                    data.recruiter_email,
                    data.follow_up_date.isoformat()
                    if data.follow_up_date else ""
                )
            )

            row = conn.execute(
                lookup + " WHERE a.id = ?",
                (id,)
            ).fetchone()

            return dict(row)

    return router