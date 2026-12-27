import io
import re
import zipfile
from pathlib import Path

from docx import Document
from fastapi import APIRouter, HTTPException
from pypdf import PdfReader


SKILLS = {
    "Python": ("python",),
    "SQL": ("sql",),
    "Java": ("java",),
    "JavaScript": ("javascript",),
    "TypeScript": ("typescript",),
    "C++": ("c++",),
    "C#": ("c#",),

    "React": ("react", "react.js", "reactjs"),
    "Next.js": ("next.js", "nextjs"),
    "Node.js": ("node.js", "nodejs"),
    "HTML": ("html", "html5"),
    "CSS": ("css", "css3"),

    "FastAPI": ("fastapi", "fast api"),
    "Flask": ("flask",),
    "Django": ("django",),

    "REST API": (
        "rest api", "rest apis", "restful"
    ),
    "GraphQL": ("graphql",),

    "Git": ("git",),
    "GitHub": ("github",),
    "Docker": ("docker",),
    "Kubernetes": ("kubernetes", "k8s"),

    "CI/CD": (
        "ci/cd",
        "continuous integration",
        "continuous delivery"
    ),

    "AWS": ("aws", "amazon web services"),
    "Azure": ("azure",),
    "GCP": ("gcp", "google cloud"),

    "PostgreSQL": ("postgresql", "postgres"),
    "MySQL": ("mysql",),
    "SQLite": ("sqlite",),
    "MongoDB": ("mongodb",),
    "Redis": ("redis",),

    "Excel": ("excel",),
    "Power BI": ("power bi", "powerbi"),
    "Tableau": ("tableau",),

    "Pandas": ("pandas",),
    "NumPy": ("numpy",),
    "scikit-learn": (
        "scikit-learn", "scikit learn", "sklearn"
    ),

    "PyTorch": ("pytorch",),
    "TensorFlow": ("tensorflow",),
    "Keras": ("keras",),

    "Spark": ("apache spark", "pyspark", "spark"),
    "Kafka": ("apache kafka", "kafka"),
    "Flink": ("apache flink", "flink"),
    "Databricks": ("databricks",),
    "Snowflake": ("snowflake",),

    "ETL": ("etl", "elt"),
    "Data modeling": (
        "data modeling", "data modelling"
    ),

    "Machine learning": ("machine learning",),
    "Deep learning": ("deep learning",),

    "NLP": (
        "nlp", "natural language processing"
    ),

    "Generative AI": (
        "generative ai", "genai", "gen ai"
    ),

    "LLMs": (
        "llm",
        "llms",
        "large language model",
        "large language models"
    ),

    "RAG": (
        "rag",
        "retrieval augmented generation",
        "retrieval-augmented generation"
    ),

    "Prompt engineering": ("prompt engineering",),
    "LangChain": ("langchain",),
    "LangGraph": ("langgraph",),

    "Vector databases": (
        "vector database",
        "vector databases",
        "vector store",
        "vector stores"
    ),

    "MLflow": ("mlflow",),
    "MLOps": ("mlops",),
    "Agile": ("agile",),

    "A/B testing": ("a/b testing", "ab testing"),

    "Statistics": (
        "statistics", "statistical analysis"
    ),

    "Data visualization": (
        "data visualization", "data visualisation"
    ),

    "Business analysis": ("business analysis",),
    "Project controls": ("project controls",)
}


def extract_resume(filename, content):

    extension = Path(filename).suffix.lower()

    try:

        if extension == ".pdf":

            reader = PdfReader(io.BytesIO(content))

            if reader.is_encrypted:
                raise ValueError("Encrypted PDF")

            if len(reader.pages) > 30:
                raise ValueError("PDF exceeds 30 pages")

            text = "\n".join(
                page.extract_text() or ""
                for page in reader.pages
            )

        elif extension == ".docx":

            with zipfile.ZipFile(
                io.BytesIO(content)
            ) as archive:

                expanded_size = sum(
                    item.file_size
                    for item in archive.infolist()
                )

                if expanded_size > 30 * 1024 * 1024:
                    raise ValueError("DOCX too large")

            document = Document(io.BytesIO(content))

            parts = [
                paragraph.text
                for paragraph in document.paragraphs
            ]

            for table in document.tables:
                for row in table.rows:
                    parts.extend(
                        cell.text for cell in row.cells
                    )

            text = "\n".join(parts)

        else:
            raise ValueError("Unsupported resume type")

    except Exception:

        raise HTTPException(
            status_code=422,
            detail=(
                "Unable to read resume. Upload a valid "
                "PDF or DOCX document."
            )
        ) from None

    if not text.strip():

        raise HTTPException(
            status_code=422,
            detail=(
                "No readable text found. Upload a "
                "text-based PDF or DOCX resume."
            )
        )

    return text


def find_skills(text):

    text = text.casefold()

    text = text.replace("–", "-")
    text = text.replace("‑", "-")

    text = re.sub(r"\s+", " ", text)

    detected = set()

    for skill, aliases in SKILLS.items():

        for alias in aliases:

            pattern = (
                r"(?<!\w)"
                + re.escape(alias)
                + r"(?!\w)"
            )

            if re.search(pattern, text):

                detected.add(skill)
                break

    return detected


def match_skills(resume, job_description):

    resume_skills = find_skills(resume)

    job_skills = find_skills(job_description)

    matched = sorted(
        resume_skills & job_skills,
        key=str.casefold
    )

    missing = sorted(
        job_skills - resume_skills,
        key=str.casefold
    )

    if job_skills:

        score = round(
            len(matched) / len(job_skills) * 100,
            1
        )

    else:

        score = None

    return {
        "score": score,
        "matched": matched,
        "missing": missing,
        "job_skill_count": len(job_skills),
        "resume_skill_count": len(resume_skills),

        "method": (
            "Recognized skills found in both documents "
            "divided by recognized skills in the "
            "job description."
        )
    }


def create_resume_match_router(connection, get_one):

    router = APIRouter()

    @router.post("/api/applications/{id}/resume-match")
    def resume_match(id: int):

        with connection() as conn:

            get_one(conn, id)

            details = conn.execute(
                """
                SELECT job_description
                FROM application_details
                WHERE application_id = ?
                """,
                (id,)
            ).fetchone()

            cv = conn.execute(
                """
                SELECT filename, content
                FROM application_cv
                WHERE application_id = ?
                """,
                (id,)
            ).fetchone()

        if not details or not details[
            "job_description"
        ].strip():

            raise HTTPException(
                status_code=422,
                detail="Please save the job description first."
            )

        if not cv:

            raise HTTPException(
                status_code=422,
                detail="Please upload your resume first."
            )

        resume_text = extract_resume(
            cv["filename"],
            cv["content"]
        )

        result = match_skills(
            resume_text,
            details["job_description"]
        )

        return {
            **result,
            "filename": cv["filename"]
        }

    return router