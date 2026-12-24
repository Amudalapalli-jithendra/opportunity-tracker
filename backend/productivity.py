from datetime import date, datetime
from fastapi import APIRouter, HTTPException


def prevent_duplicate(conn, company, payload, exclude_id=-1):

    url = payload.job_url.strip()

    duplicate = conn.execute(
        """
        SELECT id FROM applications
        WHERE company_id = ?
          AND id != ?
          AND (
              (? != '' AND job_url = ?)
              OR (
                  LOWER(TRIM(job_title)) = LOWER(TRIM(?))
                  AND LOWER(TRIM(city)) = LOWER(TRIM(?))
                  AND state = ?
                  AND (
                      job_url = ''
                      OR ? = ''
                      OR job_url = ?
                  )
              )
          )
        LIMIT 1
        """,
        (
            company,
            exclude_id,
            url,
            url,
            payload.job_title,
            payload.city,
            payload.state,
            url,
            url,
        ),
    ).fetchone()

    if duplicate:
        raise HTTPException(
            status_code=409,
            detail=(
                "Possible duplicate application. "
                "Check your existing applications or provide "
                "a distinct job posting URL."
            )
        )


def create_calendar_router(connection):

    router = APIRouter()

    @router.get("/api/calendar")
    def calendar():

        with connection() as conn:

            rows = conn.execute(
                """
                SELECT
                    a.id,
                    c.name AS company,
                    a.job_title,
                    d.interview_at,
                    d.follow_up_date

                FROM applications a

                JOIN companies c
                    ON c.id = a.company_id

                JOIN application_details d
                    ON d.application_id = a.id
                """
            ).fetchall()

        events = []

        for row in rows:

            base = {
                "application_id": row["id"],
                "company": row["company"],
                "job_title": row["job_title"]
            }

            if row["interview_at"]:

                try:
                    interview = datetime.fromisoformat(
                        row["interview_at"]
                    )

                    events.append({
                        **base,
                        "type": "Interview",
                        "date": interview.date().isoformat(),
                        "time": interview.strftime("%H:%M")
                    })

                except ValueError:
                    pass

            if row["follow_up_date"]:

                try:
                    follow_up = date.fromisoformat(
                        row["follow_up_date"]
                    )

                    events.append({
                        **base,
                        "type": "Follow-up",
                        "date": follow_up.isoformat(),
                        "time": ""
                    })

                except ValueError:
                    pass

        return sorted(
            events,
            key=lambda event: (
                event["date"],
                event["time"]
            )
        )

    return router