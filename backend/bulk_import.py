import csv
import io
import re
import zipfile

from datetime import date, datetime
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request, Query
from openpyxl import load_workbook
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool


MAX_BYTES = 5 * 1024 * 1024
MAX_ROWS = 1000

ALIASES = {
    "company_name": "company",
    "role": "job_title",
    "title": "job_title",
    "position": "job_title",
    "application_status": "status",
    "date_applied": "applied_date",
    "url": "job_url",
    "job_link": "job_url",
}

FIELDS = {
    "company",
    "job_title",
    "city",
    "state",
    "status",
    "applied_date",
    "job_url",
    "notes",
}

STATUSES = {
    s.lower(): s for s in (
        "Saved",
        "Applied",
        "Assessment",
        "Interview",
        "Offer",
        "Rejected",
        "Withdrawn"
    )
}


def normalize_header(value):

    key = re.sub(
        r"[^a-z0-9]+",
        "_",
        str(value or "").strip().lower()
    ).strip("_")

    return ALIASES.get(key, key)


def cell_text(value):

    if isinstance(value, datetime):
        return value.date().isoformat()

    if isinstance(value, date):
        return value.isoformat()

    return str(value).strip() if value is not None else ""


def read_rows(iterator):

    headers = [
        normalize_header(value)
        for value in next(iterator, [])
    ]

    required = {
        "company",
        "job_title",
        "state"
    }

    if not required.issubset(headers):

        raise HTTPException(
            422,
            "Required columns: company, job_title, state."
        )

    recognized = [
        header for header in headers
        if header in FIELDS
    ]

    if len(recognized) != len(set(recognized)):

        raise HTTPException(
            422,
            "Duplicate column names in the file."
        )

    result = []

    for line, row in enumerate(iterator, start=2):

        if not any(cell_text(value) for value in row):
            continue

        if line > MAX_ROWS + 1:

            raise HTTPException(
                422,
                "Only 1000 data rows per file are allowed."
            )

        data = {

            header: (
                cell_text(row[index])
                if index < len(row)
                else ""
            )

            for index, header in enumerate(headers)

            if header in FIELDS
        }

        data["status"] = data.get("status") or "Saved"

        data["status"] = STATUSES.get(
            data["status"].lower(),
            data["status"]
        )

        data["applied_date"] = (
            data.get("applied_date") or None
        )

        result.append((line, data))

    return result


def parse_file(filename, content):

    extension = Path(filename).suffix.lower()

    try:

        if extension == ".csv":

            return read_rows(
                csv.reader(
                    io.StringIO(
                        content.decode("utf-8-sig")
                    ),
                    strict=True
                )
            )

        if extension == ".xlsx":

            with zipfile.ZipFile(
                io.BytesIO(content)
            ) as archive:

                if sum(
                    item.file_size
                    for item in archive.infolist()
                ) > 30 * 1024 * 1024:

                    raise HTTPException(
                        413,
                        "Excel content is too large."
                    )

            workbook = load_workbook(
                io.BytesIO(content),
                read_only=True,
                data_only=True
            )

            try:

                sheet = workbook.worksheets[0]

                if (
                    (sheet.max_row or 0) > MAX_ROWS + 1
                    or (sheet.max_column or 0) > 64
                ):

                    raise HTTPException(
                        422,
                        "Use at most 1000 rows and 64 columns."
                    )

                return read_rows(
                    sheet.iter_rows(
                        max_row=MAX_ROWS + 2,
                        max_col=64,
                        values_only=True
                    )
                )

            finally:

                workbook.close()

        raise HTTPException(
            415,
            "Choose a CSV or XLSX file."
        )

    except HTTPException:

        raise

    except Exception:

        raise HTTPException(
            422,
            "Unable to read file. Check its format and encoding."
        )


def create_import_router(
    application_model,
    create_application
):

    router = APIRouter()

    def import_rows(filename, content):

        rows = parse_file(filename, content)

        results = {
            "imported": 0,
            "duplicates": 0,
            "invalid": 0,
            "issues": []
        }

        for line, data in rows:

            try:

                payload = application_model.model_validate(
                    data
                )

                create_application(payload)

                results["imported"] += 1

            except ValidationError as error:

                results["invalid"] += 1

                message = "; ".join(

                    f"{'.'.join(map(str, item['loc']))}: {item['msg']}"

                    for item in error.errors(
                        include_input=False,
                        include_context=False,
                        include_url=False
                    )
                )

                results["issues"].append({
                    "row": line,
                    "type": "Invalid",
                    "message": message
                })

            except HTTPException as error:

                if error.status_code != 409:
                    raise

                results["duplicates"] += 1

                results["issues"].append({
                    "row": line,
                    "type": "Duplicate",
                    "message": str(error.detail)
                })

        return results

    @router.post("/api/import")
    async def import_applications(
        request: Request,
        filename: str = Query(
            ...,
            min_length=1,
            max_length=180
        )
    ):

        content = bytearray()

        async for chunk in request.stream():

            if len(content) + len(chunk) > MAX_BYTES:

                raise HTTPException(
                    413,
                    "File must be 5 MB or smaller."
                )

            content.extend(chunk)

        return await run_in_threadpool(
            import_rows,
            filename,
            bytes(content)
        )

    return router