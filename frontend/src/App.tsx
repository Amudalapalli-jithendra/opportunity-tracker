import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import DetailsPage from "../DetailsPage";
import RecruitersPage, {
  UpcomingReminders,
} from "./RecruitersPage";

import ImportPage from "./ImportPage";
import AnalyticsPage from "./AnalyticsPage";
import ResumeMatchPage from "./ResumeMatchPage";


// Types and Constants

const STAGES = [
  "Saved",
  "Applied",
  "Assessment",
  "Interview",
  "Offer",
  "Rejected",
  "Withdrawn",
] as const;


type Stage = (typeof STAGES)[number];

type Page =
  | "dashboard"
  | "files"
  | "calendar"
  | "recruiters"
  | "import"
  | "analytics"
  | "resume-match";

const STATES =
  "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NM NE NV NH NJ NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(" ");

type Entry = {
  company: string;
  job_title: string;
  city: string;
  state: string;
  status: Stage;
  applied_date: string | null;
  job_url: string;
  notes: string;
};

export type Application = Entry & {
  id: number;
  updated_at: string;
};

type Summary = {
  total: number;
  active: number;
  by_status: Record<Stage, number>;
  by_state: {
    state: string;
    count: number;
  }[];
};

type History = {
  id: number;
  old_status: Stage | null;
  new_status: Stage;
  changed_at: string;
};

type CalendarEvent = {
  application_id: number;
  company: string;
  job_title: string;
  type: "Interview" | "Follow-up";
  date: string;
  time: string;
};

const blank: Entry = {
  company: "",
  job_title: "",
  city: "",
  state: "NJ",
  status: "Saved",
  applied_date: null,
  job_url: "",
  notes: "",
};

const colors: Record<Stage, string> = {
  Saved: "#64748b",
  Applied: "#366bc7",
  Assessment: "#a16c20",
  Interview: "#764cb1",
  Offer: "#18846b",
  Rejected: "#b64a53",
  Withdrawn: "#8d8c92",
};


// API Request Function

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
        : "Unable to complete the request."
    );
  }

  return (
    response.status === 204
      ? undefined
      : await response.json()
  ) as T;
}


// Date Formatting

function dateKey(date: Date) {

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}


// Page Navigation

function getPageFromHash(): Page {

  const page = window.location.hash
    .slice(1)
    .split("/")[0];

  const validPages: Page[] = [
    "dashboard",
    "files",
    "calendar",
    "recruiters",
    "import",
    "analytics",
    "resume-match",
  ];

  return validPages.includes(page as Page)
    ? (page as Page)
    : "dashboard";
}


// Professional Calendar Page

function CalendarPage() {

  const [events, setEvents] =
    useState<CalendarEvent[]>([]);

  const [month, setMonth] = useState(
    () =>
      new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        1
      )
  );

  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {

    const controller = new AbortController();

    request<CalendarEvent[]>(
      "/api/calendar",
      { signal: controller.signal }
    )
      .then(setEvents)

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

  const today = dateKey(new Date());

  const year = month.getFullYear();
  const monthNumber = month.getMonth();

  const firstDay = new Date(
    year,
    monthNumber,
    1
  ).getDay();

  const calendarDays = Array.from(
    { length: 42 },
    (_, index) =>
      new Date(
        year,
        monthNumber,
        index - firstDay + 1
      )
  );

  const monthEvents = events.filter(event =>
    event.date.startsWith(
      dateKey(month).slice(0, 7)
    )
  );

  const visibleEvents = selected
    ? events.filter(event => event.date === selected)
    : monthEvents;

  function changeMonth(direction: number) {

    setMonth(
      new Date(
        year,
        monthNumber + direction,
        1
      )
    );

    setSelected("");
  }

  function selectDate(day: Date) {

    if (day.getMonth() !== monthNumber) {

      setMonth(
        new Date(
          day.getFullYear(),
          day.getMonth(),
          1
        )
      );
    }

    setSelected(dateKey(day));
  }

  return (

    <main className="professional-calendar">

      <div className="intro">

        <div>
          <h1>Interview Calendar</h1>
          <p>Organize your interviews and follow-ups.</p>
        </div>

      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <div className="pro-calendar-stats">

        <div className="panel">

          <span>Interviews this month</span>

          <h1>
            {
              monthEvents.filter(
                event => event.type === "Interview"
              ).length
            }
          </h1>

        </div>

        <div className="panel">

          <span>Follow-ups this month</span>

          <h1>
            {
              monthEvents.filter(
                event => event.type === "Follow-up"
              ).length
            }
          </h1>

        </div>

      </div>

      <section className="pro-calendar-panel">

        <div className="pro-calendar-header">

          <h2>
            {month.toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })}
          </h2>

          <div className="pro-calendar-controls">

            <button
              aria-label="Previous month"
              onClick={() => changeMonth(-1)}
            >
              ‹
            </button>

            <button
              onClick={() => {

                const now = new Date();

                setMonth(
                  new Date(
                    now.getFullYear(),
                    now.getMonth(),
                    1
                  )
                );

                setSelected(dateKey(now));
              }}
            >
              Today
            </button>

            <button
              aria-label="Next month"
              onClick={() => changeMonth(1)}
            >
              ›
            </button>

          </div>

        </div>

        <div className="pro-calendar-grid">

          {[
            "Sun", "Mon", "Tue", "Wed",
            "Thu", "Fri", "Sat",
          ].map(day => (

            <div
              className="pro-weekday"
              key={day}
            >
              {day}
            </div>

          ))}

          {calendarDays.map(day => {

            const key = dateKey(day);

            const dayEvents = events.filter(
              event => event.date === key
            );

            const classes = [
              "pro-day",
              day.getMonth() !== monthNumber
                ? "outside-month"
                : "",
              key === today ? "today" : "",
              key === selected ? "selected" : "",
            ].join(" ");

            return (

              <button
                key={key}
                className={classes}
                onClick={() => selectDate(day)}
                aria-pressed={key === selected}
                aria-label={
                  key + ", " + dayEvents.length + " events"
                }
              >

                <span className="pro-day-number">
                  {day.getDate()}
                </span>

                <div className="pro-day-events">

                  {dayEvents.slice(0, 2).map(event => (

                    <span
                      key={
                        event.application_id +
                        event.type
                      }
                      className={
                        event.type === "Interview"
                          ? "pro-event interview-event"
                          : "pro-event followup-event"
                      }
                    >

                      {event.company}

                    </span>

                  ))}

                  {dayEvents.length > 2 && (

                    <span className="pro-more-events">
                      +{dayEvents.length - 2} more
                    </span>

                  )}

                </div>

              </button>

            );

          })}

        </div>

        <div className="pro-calendar-legend">

          <span>
            <i className="interview-dot" />
            Interview
          </span>

          <span>
            <i className="followup-dot" />
            Follow-up
          </span>

        </div>

      </section>

      <section className="panel pro-agenda">

        <div className="pro-calendar-header">

          <h2>
            {selected ? selected : "Monthly Schedule"}
          </h2>

          {selected && (

            <button
              className="button secondary"
              onClick={() => setSelected("")}
            >
              View all
            </button>

          )}

        </div>

        {visibleEvents.map(event => (

          <div
            className="pro-agenda-item"
            key={
              event.application_id +
              "-" +
              event.type
            }
          >

            <div>

              <strong>{event.company}</strong>

              <p>{event.job_title}</p>

              <span className="sub">

                {event.date}

                {event.time
                  ? " · " + event.time + " (local time)"
                  : ""}

              </span>

            </div>

            <span
              className={
                event.type === "Interview"
                  ? "pro-event interview-event"
                  : "pro-event followup-event"
              }
            >
              {event.type}
            </span>

          </div>

        ))}

        {visibleEvents.length === 0 && (

          <div className="empty">

            {loading
              ? "Loading schedule..."
              : "No events scheduled."}

          </div>

        )}

      </section>

    </main>

  );
}


// Main Application

function App() {

  const [currentPage, setCurrentPage] =
    useState<Page>(getPageFromHash);

  useEffect(() => {

    const syncPage = () =>
      setCurrentPage(getPageFromHash());

    window.addEventListener(
      "hashchange",
      syncPage
    );

    return () =>
      window.removeEventListener(
        "hashchange",
        syncPage
      );

  }, []);

  function navigatePage(page: Page) {

    setCurrentPage(page);

    window.location.hash = page;
  }


  // Dark Mode

  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem("ot-theme") === "dark"
  );

  useEffect(() => {

    document.documentElement.dataset.theme =
      darkMode ? "dark" : "light";

    localStorage.setItem(
      "ot-theme",
      darkMode ? "dark" : "light"
    );

  }, [darkMode]);


  // Application States

  const [items, setItems] =
    useState<Application[]>([]);

  const [summary, setSummary] =
    useState<Summary | null>(null);

  const [search, setSearch] = useState("");

  const [status, setStatus] =
    useState<Stage | "">("");

  const [state, setState] = useState("");

  const [sort, setSort] =
    useState<"recent" | "company" | "date">("recent");

  const [refresh, setRefresh] = useState(0);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [form, setForm] =
    useState<Entry | null>(null);

  const [editing, setEditing] =
    useState<number | null>(null);

  const [saving, setSaving] = useState(false);

  const [formError, setFormError] = useState("");

  const [timeline, setTimeline] = useState<{
    item: Application;
    entries: History[];
  } | null>(null);

  const [deleting, setDeleting] =
    useState<number | null>(null);

  const [notice, setNotice] = useState("");

  const [page, setPage] = useState(1);

  const pageSize = 12;


  // Load Application Data

  useEffect(() => {

    const abort = new AbortController();

    const params = new URLSearchParams();

    if (search.trim()) {
      params.set("search", search.trim());
    }

    if (status) {
      params.set("status", status);
    }

    if (state) {
      params.set("state", state);
    }

    setLoading(true);

    const timer = window.setTimeout(() => {

      Promise.all([

        request<Application[]>(
          "/api/applications?" + params,
          { signal: abort.signal }
        ),

        request<Summary>(
          "/api/summary",
          { signal: abort.signal }
        ),

      ])

        .then(([applications, summaryData]) => {

          setItems(applications);
          setSummary(summaryData);
          setError("");

        })

        .catch((error: Error) => {

          if (error.name !== "AbortError") {
            setError(error.message);
          }

        })

        .finally(() => {

          if (!abort.signal.aborted) {
            setLoading(false);
          }

        });

    }, 150);

    return () => {

      window.clearTimeout(timer);
      abort.abort();

    };

  }, [search, status, state, refresh, currentPage]);


  // Sort Applications

  const sorted = useMemo(() => {

    const copy = [...items];

    if (sort === "company") {

      copy.sort((a, b) =>
        a.company.localeCompare(b.company)
      );

    }

    if (sort === "date") {

      copy.sort((a, b) =>
        (b.applied_date || "").localeCompare(
          a.applied_date || ""
        )
      );

    }

    return copy;

  }, [items, sort]);

  useEffect(() => {

    setPage(1);

  }, [search, status, state, sort, refresh]);

  const pages = Math.max(
    1,
    Math.ceil(sorted.length / pageSize)
  );

  useEffect(() => {

    setPage(previous => Math.min(previous, pages));

  }, [pages]);

  const shown = sorted.slice(
    (page - 1) * pageSize,
    page * pageSize
  );


  // Add or Edit Application

  function openForm(item?: Application) {

    setEditing(item?.id ?? null);

    setForm(
      item ? { ...item } : { ...blank }
    );

    setFormError("");
    setNotice("");
  }


  // Save Application

  async function submit(e: FormEvent) {

    e.preventDefault();

    if (!form) return;

    setSaving(true);
    setFormError("");

    try {

      await request<Application>(

        editing === null
          ? "/api/applications"
          : "/api/applications/" + editing,

        {
          method: editing === null ? "POST" : "PUT",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify(form),
        }

      );

      setNotice(
        editing === null
          ? "Application added."
          : "Application updated."
      );

      setForm(null);
      setRefresh(n => n + 1);

    } catch (error) {

      setFormError((error as Error).message);

    } finally {

      setSaving(false);

    }
  }


  // Update Application Status

  async function changeStatus(
    item: Application,
    next: Stage
  ) {

    try {

      await request(
        "/api/applications/" + item.id,

        {
          method: "PUT",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            ...item,
            status: next,
          }),
        }
      );

      setNotice("Application status updated.");

      setRefresh(n => n + 1);

    } catch (error) {

      setError((error as Error).message);

    }
  }


  // Application History

  async function viewHistory(item: Application) {

    try {

      const entries = await request<History[]>(
        "/api/applications/" +
        item.id +
        "/history"
      );

      setTimeline({ item, entries });

    } catch (error) {

      setError((error as Error).message);

    }
  }


  // Delete Application

  async function remove(id: number) {

    try {

      await request(
        "/api/applications/" + id,
        { method: "DELETE" }
      );

      setDeleting(null);

      setNotice("Application removed.");

      setRefresh(n => n + 1);

    } catch (error) {

      setError((error as Error).message);

      setDeleting(null);

    }
  }


  // Update Input Fields

  function update<K extends keyof Entry>(
    key: K,
    value: Entry[K]
  ) {

    setForm(previous =>
      previous
        ? { ...previous, [key]: value }
        : previous
    );

  }


  // Navigation

  const navigation: {
    key: Page;
    label: string;
  }[] = [

    { key: "dashboard", label: "Dashboard" },

    { key: "files", label: "Application Files" },

    { key: "calendar", label: "Interview Calendar" },

    { key: "recruiters", label: "Recruiters" },

    { key: "import", label: "Import" },

    { key: "analytics", label: "Analytics" },

    { key: "resume-match", label: "Resume Match" },

  ];


  return (

    <div className="shell">

      {/* Header */}

      <header className="top">

        <div className="brand">

          <div className="mark">OT</div>

          <div>

            <strong>Opportunity Tracker</strong>

            <span>Personal application workspace</span>

          </div>

        </div>


        {/* Navigation */}

        <nav className="navigation">

          {navigation.map(item => (

            <button
              key={item.key}

              className={
                currentPage === item.key
                  ? "button primary"
                  : "button secondary"
              }

              aria-current={
                currentPage === item.key
                  ? "page"
                  : undefined
              }

              onClick={() => navigatePage(item.key)}
            >

              {item.label}

            </button>

          ))}

        </nav>


        {/* Dark Mode Button */}

        <button
          className="button secondary"

          aria-pressed={darkMode}

          onClick={() =>
            setDarkMode(previous => !previous)
          }
        >

          {darkMode
            ? "☀ Light mode"
            : "☾ Dark mode"}

        </button>


        {/* Export CSV */}

        <a
          className="button secondary"
          href="/api/export"
        >

          Export CSV

        </a>

      </header>


      {/* Page Navigation */}

      {currentPage === "files" ? (

        <DetailsPage />

      ) : currentPage === "calendar" ? (

        <CalendarPage />

      ) : currentPage === "recruiters" ? (

        <RecruitersPage />

      ) : currentPage === "import" ? (

        <ImportPage
          onImported={() => setRefresh(n => n + 1)}
        />

      ) : currentPage === "analytics" ? (

        <AnalyticsPage />

      ) : currentPage === "resume-match" ? (

        <ResumeMatchPage />

      ) : (

        <main>

          <div className="intro">

            <div>

              <h1>Applications</h1>

              <p>
                Track opportunities and see where you stand.
              </p>

            </div>

            <button
              className="button primary"
              onClick={() => openForm()}
            >

              + Add application

            </button>

          </div>


          {/* Messages */}

          {error && (

            <div className="alert" role="alert">

              {error}

              <button
                onClick={() => setRefresh(n => n + 1)}
              >

                Retry

              </button>

            </div>

          )}

          {notice && (

            <div className="notice" role="status">

              {notice}

              <button
                aria-label="Dismiss notice"
                onClick={() => setNotice("")}
              >

                ×

              </button>

            </div>

          )}


          {/* Dashboard Metrics */}

          <div className="metrics">

            {[
              ["Total opportunities", summary?.total],
              ["Active applications", summary?.active],
              ["Interviews", summary?.by_status.Interview],
              ["Offers", summary?.by_status.Offer],
            ].map(([label, number]) => (

              <div className="metric" key={label}>

                <span>{label}</span>

                <strong>{number ?? "—"}</strong>

              </div>

            ))}

          </div>


          {/* Upcoming Reminders */}

          <UpcomingReminders
            refresh={refresh}
            onOpenCalendar={() =>
              navigatePage("calendar")
            }
          />


          {/* Dashboard Charts */}

          <div className="insights">

            <section className="panel">

              <h2>Application pipeline</h2>

              <div className="stage-chart">

                {STAGES.map(stage => (

                  <button
                    className="stage-row"
                    key={stage}

                    aria-pressed={status === stage}

                    onClick={() =>
                      setStatus(
                        status === stage ? "" : stage
                      )
                    }
                  >

                    <span>{stage}</span>

                    <span className="bar-track">

                      <span
                        className="bar"

                        style={{
                          width:
                            ((summary?.by_status[stage] ?? 0) /
                              Math.max(summary?.total ?? 0, 1)) *
                              100 + "%",

                          background: colors[stage],
                        }}
                      />

                    </span>

                    <strong>

                      {summary?.by_status[stage] ?? 0}

                    </strong>

                  </button>

                ))}

              </div>

            </section>


            {/* Top States */}

            <section className="panel">

              <h2>Top states</h2>

              <div className="states">

                {summary?.by_state.slice(0, 6).map(item => (

                  <button
                    className="state-row"
                    key={item.state}

                    aria-pressed={state === item.state}

                    onClick={() =>
                      setState(
                        state === item.state ? "" : item.state
                      )
                    }
                  >

                    <span className="state-code">

                      {item.state}

                    </span>

                    <span className="bar-track">

                      <span
                        className="bar"

                        style={{
                          width:
                            (item.count /
                              Math.max(summary.total, 1)) *
                              100 + "%",
                        }}
                      />

                    </span>

                    <strong>{item.count}</strong>

                  </button>

                ))}

                {summary?.by_state.length === 0 && (

                  <p>No applications yet.</p>

                )}

              </div>

            </section>

          </div>


          {/* Applications Table */}

          <section className="panel table-panel">

            <div className="table-head">

              <div>

                <h2>All opportunities</h2>

                <span className="sub">

                  {sorted.length} matching records

                </span>

              </div>

              <button
                className="text-button"

                onClick={() => {

                  setSearch("");
                  setStatus("");
                  setState("");
                  setSort("recent");

                }}
              >

                Clear filters

              </button>

            </div>


            {/* Search Filters */}

            <div className="filters">

              <label className="search">

                <span>Search</span>

                <input
                  placeholder="Company, role or city"

                  value={search}

                  onChange={e => setSearch(e.target.value)}
                />

              </label>

              <label>

                <span>Status</span>

                <select
                  value={status}

                  onChange={e =>
                    setStatus(e.target.value as Stage | "")
                  }
                >

                  <option value="">All statuses</option>

                  {STAGES.map(stage => (

                    <option key={stage}>{stage}</option>

                  ))}

                </select>

              </label>

              <label>

                <span>State</span>

                <select
                  value={state}

                  onChange={e => setState(e.target.value)}
                >

                  <option value="">All states</option>

                  {STATES.map(item => (

                    <option key={item}>{item}</option>

                  ))}

                </select>

              </label>

              <label>

                <span>Sort by</span>

                <select
                  value={sort}

                  onChange={e =>
                    setSort(e.target.value as typeof sort)
                  }
                >

                  <option value="recent">
                    Last updated
                  </option>

                  <option value="company">
                    Company
                  </option>

                  <option value="date">
                    Application date
                  </option>

                </select>

              </label>

            </div>


            {/* Table */}

            <div className="table-scroll">

              <table>

                <thead>

                  <tr>

                    <th>Company / role</th>

                    <th>Location</th>

                    <th>Status</th>

                    <th>Applied</th>

                    <th>Actions</th>

                  </tr>

                </thead>

                <tbody>

                  {shown.map(application => (

                    <tr key={application.id}>

                      <td>

                        <strong>

                          {application.company}

                        </strong>

                        <div className="sub">

                          {application.job_title}

                        </div>

                        {application.job_url && (

                          <a
                            href={application.job_url}

                            target="_blank"

                            rel="noreferrer"
                          >

                            Job posting ↗

                          </a>

                        )}

                      </td>

                      <td>

                        {application.city
                          ? application.city + ", "
                          : ""}

                        {application.state}

                      </td>

                      <td>

                        <select
                          className="stage-select"

                          aria-label={
                            "Status for " +
                            application.company +
                            " " +
                            application.job_title
                          }

                          style={{
                            color: colors[application.status],
                          }}

                          value={application.status}

                          onChange={e =>
                            changeStatus(
                              application,
                              e.target.value as Stage
                            )
                          }
                        >

                          {STAGES.map(stage => (

                            <option key={stage}>

                              {stage}

                            </option>

                          ))}

                        </select>

                      </td>

                      <td>

                        {application.applied_date || "—"}

                      </td>

                      <td className="actions">

                        <button
                          onClick={() => openForm(application)}
                        >

                          Edit

                        </button>

                        <button
                          onClick={() => navigatePage("files")}
                        >

                          Files

                        </button>

                        <button
                          onClick={() => viewHistory(application)}
                        >

                          History

                        </button>

                        <button
                          className="delete"

                          onClick={() =>
                            setDeleting(application.id)
                          }
                        >

                          Delete

                        </button>

                      </td>

                    </tr>

                  ))}

                  {shown.length === 0 && (

                    <tr>

                      <td colSpan={5} className="empty">

                        {loading
                          ? "Loading applications..."
                          : "No matching opportunities. Add an application or change your filters."}

                      </td>

                    </tr>

                  )}

                </tbody>

              </table>

            </div>


            {/* Pagination */}

            <div className="pagination">

              <span>

                {sorted.length
                  ? (page - 1) * pageSize +
                    1 +
                    "–" +
                    Math.min(
                      page * pageSize,
                      sorted.length
                    )
                  : "0"}

                {" "}of {sorted.length}

              </span>

              <button
                disabled={page === 1}

                onClick={() => setPage(n => n - 1)}
              >

                Previous

              </button>

              <span>

                {page} / {pages}

              </span>

              <button
                disabled={page >= pages}

                onClick={() => setPage(n => n + 1)}
              >

                Next

              </button>

            </div>

          </section>

        </main>

      )}


      {/* Add and Edit Application Popup */}

      {form && (

        <div
          className="overlay"

          onMouseDown={e => {

            if (
              e.target === e.currentTarget &&
              !saving
            ) {

              setForm(null);

            }

          }}
        >

          <section
            className="dialog"

            role="dialog"

            aria-modal="true"

            aria-labelledby="form-title"
          >

            <div className="dialog-head">

              <h2 id="form-title">

                {editing === null
                  ? "Add application"
                  : "Edit application"}

              </h2>

              <button
                aria-label="Close"

                disabled={saving}

                onClick={() => setForm(null)}
              >

                ×

              </button>

            </div>

            <form onSubmit={submit}>

              {formError && (

                <div className="alert" role="alert">

                  {formError}

                </div>

              )}

              <label>

                Company

                <input
                  required

                  autoFocus

                  maxLength={120}

                  value={form.company}

                  onChange={e =>
                    update("company", e.target.value)
                  }
                />

              </label>

              <label>

                Job title

                <input
                  required

                  maxLength={160}

                  value={form.job_title}

                  onChange={e =>
                    update("job_title", e.target.value)
                  }
                />

              </label>

              <div className="form-grid">

                <label>

                  City

                  <input
                    value={form.city}

                    onChange={e =>
                      update("city", e.target.value)
                    }
                  />

                </label>

                <label>

                  State

                  <select
                    value={form.state}

                    onChange={e =>
                      update("state", e.target.value)
                    }
                  >

                    {STATES.map(item => (

                      <option key={item}>{item}</option>

                    ))}

                  </select>

                </label>

              </div>

              <div className="form-grid">

                <label>

                  Status

                  <select
                    value={form.status}

                    onChange={e =>
                      update(
                        "status",
                        e.target.value as Stage
                      )
                    }
                  >

                    {STAGES.map(stage => (

                      <option key={stage}>{stage}</option>

                    ))}

                  </select>

                </label>

                <label>

                  Applied date

                  <input
                    type="date"

                    value={form.applied_date || ""}

                    onChange={e =>
                      update(
                        "applied_date",
                        e.target.value || null
                      )
                    }
                  />

                </label>

              </div>

              <label>

                Job URL

                <input
                  type="url"

                  placeholder="https://..."

                  value={form.job_url}

                  onChange={e =>
                    update("job_url", e.target.value)
                  }
                />

              </label>

              <label>

                Notes

                <textarea
                  rows={3}

                  maxLength={3000}

                  value={form.notes}

                  onChange={e =>
                    update("notes", e.target.value)
                  }
                />

              </label>

              <div className="form-actions">

                <button
                  type="button"

                  className="button secondary"

                  disabled={saving}

                  onClick={() => setForm(null)}
                >

                  Cancel

                </button>

                <button
                  type="submit"

                  className="button primary"

                  disabled={saving}
                >

                  {saving
                    ? "Saving..."
                    : "Save application"}

                </button>

              </div>

            </form>

          </section>

        </div>

      )}


      {/* Application History Popup */}

      {timeline && (

        <div className="overlay">

          <section
            className="dialog"

            role="dialog"

            aria-modal="true"
          >

            <div className="dialog-head">

              <h2>Status history</h2>

              <button
                aria-label="Close"

                onClick={() => setTimeline(null)}
              >

                ×

              </button>

            </div>

            <p className="sub">

              {timeline.item.company} ·{" "}

              {timeline.item.job_title}

            </p>

            <ol className="history">

              {timeline.entries.map(history => (

                <li key={history.id}>

                  <strong>

                    {history.old_status
                      ? history.old_status + " → "
                      : ""}

                    {history.new_status}

                  </strong>

                  <span>{history.changed_at} UTC</span>

                </li>

              ))}

            </ol>

            <button
              className="button secondary"

              onClick={() => setTimeline(null)}
            >

              Close

            </button>

          </section>

        </div>

      )}


      {/* Delete Confirmation Popup */}

      {deleting !== null && (

        <div className="overlay">

          <section
            className="dialog small"

            role="dialog"

            aria-modal="true"
          >

            <h2>Delete this application?</h2>

            <p>

              This also removes its status history,
              saved details and resume.
              This action cannot be undone.

            </p>

            <div className="form-actions">

              <button
                className="button secondary"

                onClick={() => setDeleting(null)}
              >

                Cancel

              </button>

              <button
                className="button danger"

                onClick={() => remove(deleting)}
              >

                Delete

              </button>

            </div>

          </section>

        </div>

      )}

    </div>

  );
}

export default App;