import {
  useEffect,
  useState,
  type FormEvent
} from "react";

type Recruiter = {
  application_id: number;
  company: string;
  job_title: string;
  status: string;
  recruiter_name: string;
  recruiter_email: string;
  follow_up_date: string;
};

type CalendarEvent = {
  application_id: number;
  company: string;
  job_title: string;
  type: "Interview" | "Follow-up";
  date: string;
  time: string;
};

function localDate(date: Date) {

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

async function request<T>(
  url: string,
  options?: RequestInit
): Promise<T> {

  const response = await fetch(url, options);

  if (!response.ok) {

    const body = await response.json().catch(() => ({}));

    throw new Error(
      typeof body.detail === "string"
        ? body.detail
        : "Unable to complete request."
    );
  }

  return response.json();
}


// Dashboard Reminders Component

export function UpcomingReminders({
  refresh,
  onOpenCalendar,
}: {
  refresh: number;
  onOpenCalendar: () => void;
}) {

  const [events, setEvents] =
    useState<CalendarEvent[]>([]);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {

    const controller = new AbortController();

    setLoading(true);
    setError("");

    request<CalendarEvent[]>(
      "/api/calendar",
      { signal: controller.signal }
    )
      .then(setEvents)
      .catch((error: Error) => {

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

  }, [refresh]);

  const today = localDate(new Date());

  const end = new Date();

  end.setDate(end.getDate() + 6);

  const deadline = localDate(end);

  const upcoming = events.filter(
    event =>
      event.date >= today &&
      event.date <= deadline
  );

  const overdue = events.filter(
    event =>
      event.type === "Follow-up" &&
      event.date < today
  );

  const reminders = [...overdue, ...upcoming];

  return (

    <section className="panel reminders-panel">

      <div className="reminders-header">

        <div>

          <h2>Upcoming reminders</h2>

          <span className="sub">

            {upcoming.length} in the next 7 days

            {" · "}

            {overdue.length} overdue follow-ups

          </span>

        </div>

        <button
          className="button secondary"
          onClick={onOpenCalendar}
        >
          Open calendar
        </button>

      </div>

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      {!error && reminders.slice(0, 5).map((event) => (

        <div
          className="reminder-row"
          key={event.application_id + "-" + event.type}
        >

          <div>

            <strong>{event.company}</strong>

            <p>{event.job_title}</p>

            <span className="sub">

              {event.date}

              {event.time
                ? " · " + event.time + " local"
                : ""}

            </span>

          </div>

          <span
            className={
              event.date < today
                ? "reminder-badge overdue"
                : event.type === "Interview"
                ? "reminder-badge interview"
                : "reminder-badge followup"
            }
          >

            {event.date < today
              ? "Overdue"
              : event.type}

          </span>

        </div>

      ))}

      {!error && reminders.length === 0 && (

        <p className="sub">

          {loading
            ? "Loading reminders..."
            : "No upcoming or overdue reminders."}

        </p>

      )}

      {!error && reminders.length > 5 && (

        <p className="sub">
          {reminders.length - 5} more —
          see calendar or recruiters.
        </p>

      )}

    </section>
  );
}


// Recruiter Management Page

export default function RecruitersPage() {

  const [items, setItems] = useState<Recruiter[]>([]);

  const [search, setSearch] = useState("");

  const [editing, setEditing] =
    useState<Recruiter | null>(null);

  const [message, setMessage] = useState("");

  const [error, setError] = useState("");

  const [busy, setBusy] = useState(false);

  const [loading, setLoading] = useState(true);

  useEffect(() => {

    const controller = new AbortController();

    request<Recruiter[]>(
      "/api/recruiters",
      { signal: controller.signal }
    )
      .then(setItems)
      .catch((error: Error) => {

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

  const filtered = items.filter(item =>

    [
      item.company,
      item.job_title,
      item.recruiter_name,
      item.recruiter_email
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase())

  );


  // Save recruiter details

  async function saveContact(item: Recruiter) {

    setBusy(true);
    setError("");
    setMessage("");

    try {

      const saved = await request<Recruiter>(
        "/api/recruiters/" + item.application_id,

        {
          method: "PUT",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({

            recruiter_name: item.recruiter_name,

            recruiter_email: item.recruiter_email,

            follow_up_date: item.follow_up_date || null,

          }),
        }
      );

      setItems(previous =>
        previous.map(record =>

          record.application_id === saved.application_id
            ? saved
            : record

        )
      );

      setEditing(null);

      setMessage("Contact updated.");

    } catch (error) {

      setError((error as Error).message);

    } finally {

      setBusy(false);

    }
  }

  function submit(event: FormEvent) {

    event.preventDefault();

    if (editing) {
      saveContact(editing);
    }
  }


  return (

    <main className="recruiters-page">

      <div className="intro">

        <div>

          <h1>Recruiters</h1>

          <p>
            Manage your recruiter contacts and follow-up dates.
          </p>

        </div>

      </div>

      {message && (
        <div className="notice" role="status">
          {message}
        </div>
      )}

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <section className="panel">

        <label>

          Search contacts

          <input
            placeholder="Company, role, name or email"
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />

        </label>

        <div className="recruiter-list">

          {filtered.map((item) => (

            <article
              className="recruiter-card"
              key={item.application_id}
            >

              <div>

                <strong>{item.company}</strong>

                <p>
                  {item.job_title} · {item.status}
                </p>

                <p>
                  {item.recruiter_name ||
                    "No recruiter saved"}
                </p>

                {item.recruiter_email && (

                  <a
                    href={
                      "mailto:" +
                      encodeURIComponent(
                        item.recruiter_email
                      ).replace(/%40/g, "@")
                    }
                  >
                    {item.recruiter_email}
                  </a>

                )}

                {item.follow_up_date && (

                  <span className="sub">
                    Follow-up: {item.follow_up_date}
                  </span>

                )}

              </div>

              <div className="recruiter-actions">

                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setEditing({ ...item })}
                >
                  Edit contact
                </button>

                {item.follow_up_date && (

                  <button
                    className="button secondary"
                    disabled={busy || editing !== null}
                    onClick={() => {

                      if (
                        window.confirm(
                          "Mark this follow-up complete?"
                        )
                      ) {

                        saveContact({
                          ...item,
                          follow_up_date: ""
                        });

                      }

                    }}
                  >
                    Mark complete
                  </button>

                )}

              </div>

            </article>

          ))}

          {!filtered.length && (

            <p className="empty">

              {loading
                ? "Loading contacts..."
                : "No matching applications. Add an application first."}

            </p>

          )}

        </div>

      </section>


      {/* Edit Recruiter Modal */}

      {editing && (

        <div className="overlay">

          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="recruiter-form-title"
          >

            <div className="dialog-head">

              <h2 id="recruiter-form-title">
                Edit contact — {editing.company}
              </h2>

              <button
                aria-label="Close"
                disabled={busy}
                onClick={() => setEditing(null)}
              >
                ×
              </button>

            </div>

            {error && (
              <div className="alert" role="alert">
                {error}
              </div>
            )}

            <form onSubmit={submit}>

              <label>

                Recruiter name

                <input
                  value={editing.recruiter_name}
                  maxLength={200}
                  disabled={busy}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      recruiter_name: event.target.value,
                    })
                  }
                />

              </label>

              <label>

                Recruiter email

                <input
                  type="email"
                  value={editing.recruiter_email}
                  maxLength={254}
                  disabled={busy}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      recruiter_email: event.target.value,
                    })
                  }
                />

              </label>

              <label>

                Follow-up date

                <input
                  type="date"
                  value={editing.follow_up_date}
                  disabled={busy}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      follow_up_date: event.target.value,
                    })
                  }
                />

              </label>

              <div className="form-actions">

                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="button primary"
                  disabled={busy}
                >
                  Save contact
                </button>

              </div>

            </form>

          </section>

        </div>

      )}

    </main>
  );
}


