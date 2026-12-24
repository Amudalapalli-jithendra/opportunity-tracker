import { useEffect, useState } from "react";

type Application = {
  id: number;
  company: string;
  job_title: string;
  status: string;
  city: string;
  state: string;
  job_url: string;
};

const emptyDetails = {
  job_id: "",
  job_description: "",
  salary: "",
  work_model: "",
  source: "",
  recruiter_name: "",
  recruiter_email: "",
  interview_at: "",
  follow_up_date: "",
  interview_notes: "",
};

type Details = typeof emptyDetails;

type CV = {
  filename: string;
  size: number;
};

async function request(url: string, options?: RequestInit) {
  const response = await fetch(url, options);

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));

    throw new Error(
      typeof error.detail === "string"
        ? error.detail
        : "Request failed"
    );
  }

  if (response.status === 204) return null;

  return response.json();
}

export default function DetailsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [selected, setSelected] = useState("");
  const [details, setDetails] = useState<Details>(emptyDetails);
  const [cv, setCV] = useState<CV | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadedID, setLoadedID] = useState("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    request("/api/applications")
      .then(setApplications)
      .catch((error) => setMessage(error.message));
  }, []);

  useEffect(() => {
    let cancelled = false;

    setCV(null);
    setFile(null);
    setDetails(emptyDetails);
    setLoadedID("");
    setDirty(false);
    setMessage("");

    if (!selected) {
      setLoading(false);
      return;
    }

    setLoading(true);

    request(`/api/applications/${selected}/details`)
      .then((data) => {
        if (!cancelled) {
          setDetails(data.details);
          setCV(data.cv);
          setLoadedID(selected);
        }
      })
      .catch((error) => {
        if (!cancelled) setMessage(error.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selected]);

  function updateField(field: keyof Details, value: string) {
    setDetails((previous) => ({
      ...previous,
      [field]: value,
    }));

    setDirty(true);
  }

  async function saveDetails() {
    setBusy(true);

    try {
      await request(
        `/api/applications/${selected}/details`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(details),
        }
      );

      setDirty(false);
      setMessage("Application details saved successfully.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function uploadCV() {
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setMessage("Maximum file size is 10 MB.");
      return;
    }

    setBusy(true);

    try {
      const data = await request(
        `/api/applications/${selected}/cv?filename=${
          encodeURIComponent(file.name)
        }`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/octet-stream",
          },
          body: file,
        }
      );

      setCV(data.cv);
      setFile(null);
      setMessage("Resume uploaded successfully.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function removeCV() {
    if (!window.confirm("Remove the saved resume?")) return;

    setBusy(true);

    try {
      await request(
        `/api/applications/${selected}/cv`,
        { method: "DELETE" }
      );

      setCV(null);
      setMessage("Resume removed.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const application = applications.find(
    (item) => String(item.id) === selected
  );

  return (
    <main className="files-page">

      <div className="intro">
        <div>
          <h1>Application Files</h1>
          <p>Manage your resumes and job information.</p>
        </div>
      </div>

      {message && (
        <div className="notice" role="status">
          {message}
        </div>
      )}

      <div className="panel">

        <label>Select Application</label>

        <select
          value={selected}
          disabled={busy}
          onChange={(e) => {
            if (
              !dirty ||
              window.confirm("Discard unsaved changes?")
            ) {
              setSelected(e.target.value);
            }
          }}
        >
          <option value="">Select a company and position</option>

          {applications.map((item) => (
            <option key={item.id} value={item.id}>
              {item.company} — {item.job_title}
            </option>
          ))}
        </select>

      </div>

      {loading && <p>Loading details...</p>}

      {application && loadedID === selected && !loading && (
        <>
          <div className="panel">

            <h2>{application.company}</h2>

            <p>{application.job_title}</p>
            <p>Status: {application.status}</p>

            {application.job_url && (
              <a
                href={application.job_url}
                target="_blank"
                rel="noreferrer"
              >
                View original job posting
              </a>
            )}

          </div>

          <form onSubmit={(e) => {
            e.preventDefault();
            saveDetails();
          }}>

            <fieldset disabled={busy}>

              <div className="panel">

                <h2>Job Information</h2>

                <div className="form-grid">

                  {([
                    ["job_id", "Job ID"],
                    ["salary", "Salary Range"],
                    ["source", "Application Source"],
                  ] as const).map(([key, label]) => (
                    <label key={key}>
                      {label}
                      <input
                        value={details[key]}
                        onChange={(e) =>
                          updateField(key, e.target.value)
                        }
                      />
                    </label>
                  ))}

                  <label>
                    Work Model

                    <select
                      value={details.work_model}
                      onChange={(e) =>
                        updateField("work_model", e.target.value)
                      }
                    >
                      <option value="">Select</option>
                      <option>Onsite</option>
                      <option>Hybrid</option>
                      <option>Remote</option>
                    </select>
                  </label>

                </div>

                <label>
                  Job Description

                  <textarea
                    rows={12}
                    maxLength={60000}
                    value={details.job_description}
                    onChange={(e) =>
                      updateField(
                        "job_description",
                        e.target.value
                      )
                    }
                    placeholder="Paste the complete job description"
                  />
                </label>

              </div>

              <div className="panel">

                <h2>Recruiter and Interview Information</h2>

                <div className="form-grid">

                  <label>
                    Recruiter Name
                    <input
                      value={details.recruiter_name}
                      onChange={(e) =>
                        updateField(
                          "recruiter_name",
                          e.target.value
                        )
                      }
                    />
                  </label>

                  <label>
                    Recruiter Email
                    <input
                      type="email"
                      value={details.recruiter_email}
                      onChange={(e) =>
                        updateField(
                          "recruiter_email",
                          e.target.value
                        )
                      }
                    />
                  </label>

                  <label>
                    Interview Date and Time
                    <input
                      type="datetime-local"
                      value={details.interview_at}
                      onChange={(e) =>
                        updateField(
                          "interview_at",
                          e.target.value
                        )
                      }
                    />
                  </label>

                  <label>
                    Follow-up Date
                    <input
                      type="date"
                      value={details.follow_up_date}
                      onChange={(e) =>
                        updateField(
                          "follow_up_date",
                          e.target.value
                        )
                      }
                    />
                  </label>

                </div>

                <label>
                  Interview Notes

                  <textarea
                    rows={6}
                    maxLength={30000}
                    value={details.interview_notes}
                    onChange={(e) =>
                      updateField(
                        "interview_notes",
                        e.target.value
                      )
                    }
                    placeholder="Interview questions and preparation notes"
                  />

                </label>

              </div>

              <button
                type="submit"
                className="button primary"
                disabled={busy || !dirty}
              >
                Save Details
              </button>

            </fieldset>

          </form>

          <div className="panel">

            <h2>Submitted CV</h2>

            <p>Upload the resume used for this application.</p>

            <input
              key={selected}
              type="file"
              accept=".pdf,.docx"
              disabled={busy}
              onChange={(e) =>
                setFile(e.target.files?.[0] || null)
              }
            />

            <button
              className="button primary"
              disabled={!file || busy}
              onClick={uploadCV}
            >
              Upload CV
            </button>

            {cv && (
              <div className="saved-cv">

                <strong>{cv.filename}</strong>

                <a
                  className="button secondary"
                  href={`/api/applications/${selected}/cv`}
                >
                  Download CV
                </a>

                <button
                  className="button danger"
                  onClick={removeCV}
                  disabled={busy}
                >
                  Remove CV
                </button>

              </div>
            )}

          </div>

        </>
      )}

    </main>
  );
}