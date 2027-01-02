import { useState } from "react";

type ImportResult = {
  imported: number;
  duplicates: number;
  invalid: number;
  issues: {
    row: number;
    type: string;
    message: string;
  }[];
};

const columns =
  "company,job_title,city,state,status,applied_date,job_url,notes\n";

export default function ImportPage({
  onImported,
}: {
  onImported: () => void;
}) {

  const [file, setFile] = useState<File | null>(null);

  const [result, setResult] =
    useState<ImportResult | null>(null);

  const [error, setError] = useState("");

  const [busy, setBusy] = useState(false);

  const [fileKey, setFileKey] = useState(0);

  async function upload() {

    if (!file) return;

    setError("");
    setResult(null);

    if (file.size > 5 * 1024 * 1024) {

      setError("File must be 5 MB or smaller.");

      return;
    }

    setBusy(true);

    try {

      const response = await fetch(

        "/api/import?filename=" +
          encodeURIComponent(file.name),

        {
          method: "POST",

          headers: {
            "Content-Type": "application/octet-stream",
          },

          body: file,
        }
      );

      const data = await response.json();

      if (!response.ok) {

        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Import failed."
        );
      }

      setResult(data);

      setFile(null);

      setFileKey(key => key + 1);

      if (data.imported > 0) {
        onImported();
      }

    } catch (error) {

      setError((error as Error).message);

    } finally {

      setBusy(false);

    }
  }

  return (

    <main className="import-page">

      <div className="intro">

        <div>

          <h1>Import applications</h1>

          <p>
            Add multiple applications from one spreadsheet.
          </p>

        </div>

      </div>

      <section className="panel import-panel">

        <h2>Upload spreadsheet</h2>

        <p>
          CSV or XLSX — up to 5 MB and 1,000 data rows.
        </p>

        <p>
          Required columns: company, job_title and state.
          Dates must be YYYY-MM-DD or Excel date cells.
        </p>

        <a
          className="button secondary"
          href={
            "data:text/csv;charset=utf-8," +
            encodeURIComponent(columns)
          }
          download="application_template.csv"
        >
          Download CSV template
        </a>

        <label>

          Choose a file

          <input
            key={fileKey}
            type="file"
            accept=".csv,.xlsx"
            disabled={busy}
            onChange={(event) => {

              setFile(
                event.target.files?.[0] || null
              );

              setResult(null);
              setError("");

            }}
          />

        </label>

        <button
          className="button primary"
          disabled={!file || busy}
          onClick={upload}
        >
          {busy
            ? "Importing..."
            : "Import applications"}
        </button>

        <p className="sub">

          Valid applications are saved.
          Duplicate and invalid rows are skipped and reported.

        </p>

      </section>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      {result && (

        <section
          className="panel import-panel"
          aria-live="polite"
        >

          <h2>Import results</h2>

          <div className="import-stats">

            <div className="metric">

              <span>Imported</span>

              <strong>{result.imported}</strong>

            </div>

            <div className="metric">

              <span>Duplicates</span>

              <strong>{result.duplicates}</strong>

            </div>

            <div className="metric">

              <span>Invalid rows</span>

              <strong>{result.invalid}</strong>

            </div>

          </div>

          {result.issues.length > 0 && (

            <div className="table-scroll">

              <table className="import-issues">

                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Type</th>
                    <th>Reason</th>
                  </tr>
                </thead>

                <tbody>

                  {result.issues.map(issue => (

                    <tr key={issue.row}>

                      <td>{issue.row}</td>
                      <td>{issue.type}</td>
                      <td>{issue.message}</td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

          )}

        </section>



      )}

    </main>
  );
}