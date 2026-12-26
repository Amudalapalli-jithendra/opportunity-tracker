from collections import Counter
from datetime import date, datetime, timezone, timedelta
from typing import Literal

from fastapi import APIRouter, Query


SUBMITTED = {
    "Applied",
    "Assessment",
    "Interview",
    "Offer",
    "Rejected"
}

STAGES = (
    "Saved",
    "Applied",
    "Assessment",
    "Interview",
    "Offer",
    "Rejected",
    "Withdrawn"
)


def parse_date(value):

    try:

        return (
            date.fromisoformat(str(value)[:10])
            if value else None
        )

    except ValueError:

        return None


def history_date(value):

    try:

        timestamp = datetime.fromisoformat(value)

        if timestamp.tzinfo is None:

            timestamp = timestamp.replace(
                tzinfo=timezone.utc
            )

        return timestamp.astimezone().date()

    except (ValueError, TypeError):

        return None


def create_analytics_router(connection):

    router = APIRouter()

    @router.get("/api/analytics")
    def analytics(
        days: int = Query(0, ge=0, le=365),
        group: Literal[
            "day", "week", "month"
        ] = "month"
    ):

        today = date.today()

        cutoff = (
            today - timedelta(days=days - 1)
            if days else None
        )

        with connection() as conn:

            rows = conn.execute("""
                SELECT
                    a.id,
                    c.name AS company,
                    a.state,
                    a.status,
                    a.applied_date,

                    MAX(
                        CASE WHEN h.new_status IN
                        ('Applied','Assessment','Interview',
                         'Offer','Rejected')

                        OR h.old_status IN
                        ('Applied','Assessment','Interview',
                         'Offer','Rejected')

                        THEN 1 ELSE 0 END
                    ) AS submitted_before,

                    MAX(
                        CASE WHEN h.new_status = 'Interview'
                        OR h.old_status = 'Interview'
                        THEN 1 ELSE 0 END
                    ) AS interviewed,

                    MAX(
                        CASE WHEN h.new_status = 'Offer'
                        OR h.old_status = 'Offer'
                        THEN 1 ELSE 0 END
                    ) AS offered,

                    MAX(
                        CASE WHEN h.new_status = 'Rejected'
                        OR h.old_status = 'Rejected'
                        THEN 1 ELSE 0 END
                    ) AS rejected,

                    MIN(
                        CASE WHEN h.new_status = 'Interview'
                        THEN h.changed_at END
                    ) AS first_interview

                FROM applications a

                JOIN companies c
                ON c.id = a.company_id

                LEFT JOIN status_history h
                ON h.application_id = a.id

                GROUP BY a.id
            """).fetchall()

        status_counts = Counter()
        states = Counter()
        companies = Counter()
        trend = Counter()

        total = 0
        submitted = 0
        interviews = 0
        offers = 0
        rejections = 0
        undated = 0

        interview_times = []

        for row in rows:

            applied = parse_date(row["applied_date"])

            if applied and applied > today:
                applied = None

            if cutoff and (
                applied is None or applied < cutoff
            ):
                continue

            total += 1

            status_counts[row["status"]] += 1

            if not (
                applied
                or row["status"] in SUBMITTED
                or row["submitted_before"]
            ):
                continue

            submitted += 1

            states[row["state"]] += 1

            companies[row["company"]] += 1

            interviews += int(
                bool(
                    row["interviewed"]
                    or row["status"] == "Interview"
                )
            )

            offers += int(
                bool(
                    row["offered"]
                    or row["status"] == "Offer"
                )
            )

            rejections += int(
                bool(
                    row["rejected"]
                    or row["status"] == "Rejected"
                )
            )

            if applied:

                if group == "day":

                    bucket = applied.isoformat()

                elif group == "week":

                    bucket = (
                        applied
                        - timedelta(days=applied.weekday())
                    ).isoformat()

                else:

                    bucket = applied.strftime("%Y-%m")

                trend[bucket] += 1

                first = history_date(
                    row["first_interview"]
                )

                if first and applied <= first <= today:

                    interview_times.append(
                        (first - applied).days
                    )

            else:

                undated += 1

        def rate(count):

            return (
                round(count * 100 / submitted, 1)
                if submitted else None
            )

        def ranked(counter):

            return [
                {
                    "label": label,
                    "count": count
                }
                for label, count in sorted(
                    counter.items(),
                    key=lambda x: (-x[1], x[0])
                )[:10]
            ]

        return {

            "total": total,

            "submitted": submitted,

            "interviews": interviews,

            "offers": offers,

            "rejections": rejections,

            "interview_rate": rate(interviews),

            "offer_rate": rate(offers),

            "rejection_rate": rate(rejections),

            "average_days_to_interview": (
                round(
                    sum(interview_times)
                    / len(interview_times),
                    1
                )
                if interview_times else None
            ),

            "interview_time_samples": len(
                interview_times
            ),

            "undated_submitted": undated,

            "by_status": [
                {
                    "label": status,
                    "count": status_counts[status]
                }
                for status in STAGES
            ],

            "by_state": ranked(states),

            "by_company": ranked(companies),

            "trend": [
                {
                    "label": label,
                    "count": count
                }
                for label, count in sorted(
                    trend.items()
                )
            ]
        }

    return router