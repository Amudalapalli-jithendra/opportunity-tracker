import { useEffect, useState } from "react";
import { request } from "./api";
import "./resume_match.css";



type Application = {
  id: number;
  company: string;
  job_title: string;
};




type MatchResult = {
  score: number | null;
  matched: string[];
  missing: string[];
  job_skill_count: number;
  resume_skill_count: number;
  filename: string;
  method: string;
};

export default function ResumeMatchPage() {

  const [applications, setApplications] =
    useState<Application[]>([]);

  const [selected, setSelected] = useState("");

  const [result, setResult] =
    useState<MatchResult | null>(null);

  const [loading, setLoading] = useState(true);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  useEffect(() => {

    const controller = new AbortController();

    request<Application[]>(
      "/api/applications",
      { signal: controller.signal }
    )
      .then(setApplications)

      .catch((error) => {
        if (error.name !== "AbortError") {
          setError(error.message);
        }
      })

      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();

  }, []);

  async function analyzeResume() {

    if (!selected || busy) return;

    setBusy(true);
    setError("");
    setResult(null);

    try {

      const data = await request<MatchResult>(
        `/api/applications/${selected}/resume-match`,
        {
          method: "POST"
        }
      );

      setResult(data);

    } catch (error) {

      setError((error as Error).message);

    } finally {

      setBusy(false);

    }
  }

  return (

    <main className="match-page">

      <div className="intro">

        <div>

          <h1>Resume Match</h1>

          <p>
            Compare your resume with the job description.
          </p>

        </div>

      </div>

      <section className="panel match-setup">

        <label>

          Select Application

          <select
            value={selected}
            disabled={loading || busy}
            onChange={(e) => {
              setSelected(e.target.value);
              setResult(null);
              setError("");
            }}
          >

            <option value="">
              {loading
                ? "Loading applications..."
                : "Choose an application"}
            </option>

            {applications.map((application) => (

              <option
                key={application.id}
                value={application.id}
              >

                {application.company} —{" "}
                {application.job_title}

              </option>

            ))}

          </select>

        </label>

        <button
          className="button primary"
          onClick={analyzeResume}
          disabled={!selected || busy}
        >

          {busy ? "Analyzing..." : "Analyze Resume"}

        </button>

        {selected && (

          <a href={`#files/${selected}`}>

            Edit job description or uploaded resume

          </a>

        )}

      </section>

      {error && (

        <div className="alert" role="alert">

          {error}

        </div>

      )}

      {!loading && applications.length === 0 && (

        <section className="panel">

          <p>
            Add an application, save the job description,
            and upload your resume first.
          </p>

        </section>

      )}

      {result && (

        <>

          <div className="match-metrics">

            <div className="metric">

              <span>Recognized Skill Match</span>

              <strong>

                {result.score === null
                  ? "N/A"
                  : `${result.score}%`}

              </strong>

            </div>

            <div className="metric">

              <span>Matched Skills</span>

              <strong>{result.matched.length}</strong>

            </div>

            <div className="metric">

              <span>Skills Not Found</span>

              <strong>{result.missing.length}</strong>

            </div>

            <div className="metric">

              <span>Recognized Job Skills</span>

              <strong>{result.job_skill_count}</strong>

            </div>

          </div>

          <section className="panel match-score">

            <h2>Resume Analysis</h2>

            <p className="sub">
              Resume: {result.filename}
            </p>

            {result.score !== null ? (

              <>

                <div className="match-score-heading">

                  <strong>{result.score}%</strong>

                  <span>Skill Match</span>

                </div>

                <progress
                  className="match-progress"
                  value={result.score}
                  max={100}
                  aria-label="Resume skill match"
                />

                <p>

                  {result.matched.length} of{" "}
                  {result.job_skill_count} recognized
                  job skills were found in your resume.

                </p>

              </>

            ) : (

              <p>

                No recognized skills were detected in
                the job description. A match score
                cannot be calculated.

              </p>

            )}

          </section>

          {result.score !== null && (

            <div className="match-results">

              <section className="panel">

                <h2>
                  Matched Skills ({result.matched.length})
                </h2>

                <div className="match-skills">

                  {result.matched.map((skill) => (

                    <span
                      key={skill}
                      className="skill-tag matched-skill"
                    >

                      ✓ {skill}

                    </span>

                  ))}

                  {result.matched.length === 0 && (

                    <p>No recognized matches found.</p>

                  )}

                </div>

              </section>

              <section className="panel">

                <h2>
                  Skill Gaps ({result.missing.length})
                </h2>

                <div className="match-skills">

                  {result.missing.map((skill) => (

                    <span
                      key={skill}
                      className="skill-tag missing-skill"
                    >

                      {skill}

                    </span>

                  ))}

                  {result.missing.length === 0 && (

                    <p>
                      All recognized job skills appear
                      in your resume.
                    </p>

                  )}

                </div>

                <p className="sub">

                  Review the missing skills. Add them
                  to your resume only if you genuinely
                  have the relevant experience.

                </p>

              </section>

            </div>

          )}

          <section className="panel match-information">

            <h2>How the score is calculated</h2>

            <p>
              Matched skills divided by recognized
              job skills, multiplied by 100.
            </p>

            <p className="sub">

              This is a keyword-based comparison,
              not an ATS score or hiring probability.
              It does not verify proficiency or
              experience.

            </p>

          </section>

        </>

      )}

    </main>

  );
}