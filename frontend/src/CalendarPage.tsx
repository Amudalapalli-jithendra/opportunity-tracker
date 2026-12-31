import { useEffect, useState } from "react";

type CalendarEvent = {
  application_id: number;
  company: string;
  job_title: string;
  type: "Interview" | "Follow-up";
  date: string;
  time: string;
};

function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);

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

    fetch("/api/calendar", {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Unable to load the calendar.");
        }

        return response.json();
      })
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

  const year = month.getFullYear();
  const monthNumber = month.getMonth();

  const firstDay = new Date(
    year,
    monthNumber,
    1
  ).getDay();

  const daysInMonth = new Date(
    year,
    monthNumber + 1,
    0
  ).getDate();

  const monthEvents = events.filter((event) =>
    event.date.startsWith(
      dateKey(month).slice(0, 7)
    )
  );

  const visibleEvents = selected
    ? monthEvents.filter(
        (event) => event.date === selected
      )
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

  return (
    <main className="calendar-page">

      <div className="intro">
        <div>
          <h1>Interview Calendar</h1>

          <p>
            Track your interviews and recruiter follow-ups.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <div className="metrics">

        <div className="metric">
          <span>Interviews this month</span>

          <strong>
            {
              monthEvents.filter(
                (event) => event.type === "Interview"
              ).length
            }
          </strong>
        </div>

        <div className="metric">
          <span>Follow-ups this month</span>

          <strong>
            {
              monthEvents.filter(
                (event) => event.type === "Follow-up"
              ).length
            }
          </strong>
        </div>

      </div>

      <section className="panel">

        <div className="calendar-header">

          <h2>
            {month.toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })}
          </h2>

          <div className="calendar-controls">

            <button
              className="button secondary"
              onClick={() => changeMonth(-1)}
            >
              Previous
            </button>

            <button
              className="button secondary"
              onClick={() => {
                const today = new Date();

                setMonth(
                  new Date(
                    today.getFullYear(),
                    today.getMonth(),
                    1
                  )
                );

                setSelected(dateKey(today));
              }}
            >
              Today
            </button>

            <button
              className="button secondary"
              onClick={() => changeMonth(1)}
            >
              Next
            </button>

          </div>
        </div>

        <div className="calendar-grid">

          {[
            "Sun",
            "Mon",
            "Tue",
            "Wed",
            "Thu",
            "Fri",
            "Sat",
          ].map((day) => (
            <div
              key={day}
              className="calendar-weekday"
            >
              {day}
            </div>
          ))}

          {Array.from(
            { length: firstDay },
            (_, index) => (
              <div
                key={"empty-" + index}
                className="calendar-blank"
              />
            )
          )}

          {Array.from(
            { length: daysInMonth },
            (_, index) => {

              const day = index + 1;

              const date = dateKey(
                new Date(year, monthNumber, day)
              );

              const dayEvents = monthEvents.filter(
                (event) => event.date === date
              );

              return (
                <button
                  key={date}
                  className={
                    "calendar-day " +
                    (selected === date ? "selected" : "")
                  }
                  aria-pressed={selected === date}
                  aria-label={
                    date + ": " + dayEvents.length + " events"
                  }
                  onClick={() =>
                    setSelected(
                      selected === date ? "" : date
                    )
                  }
                >
                  <strong>{day}</strong>

                  {dayEvents.some(
                    (e) => e.type === "Interview"
                  ) && (
                    <span className="calendar-tag interview">
                      Interview
                    </span>
                  )}

                  {dayEvents.some(
                    (e) => e.type === "Follow-up"
                  ) && (
                    <span className="calendar-tag followup">
                      Follow-up
                    </span>
                  )}

                </button>
              );
            }
          )}

        </div>
      </section>

      <section className="panel calendar-event-list">

        <div className="calendar-header">
          <h2>
            {selected
              ? "Schedule: " + selected
              : "This month's schedule"}
          </h2>

          {selected && (
            <button
              className="text-button"
              onClick={() => setSelected("")}
            >
              Show all dates
            </button>
          )}
        </div>

        {visibleEvents.map((event) => (
          <div
            className="calendar-event"
            key={event.application_id + "-" + event.type}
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
                "calendar-tag " +
                (event.type === "Interview"
                  ? "interview"
                  : "followup")
              }
            >
              {event.type}
            </span>

          </div>
        ))}

        {visibleEvents.length === 0 && (
          <p className="empty">
            {loading
              ? "Loading schedule..."
              : "Nothing scheduled. Add dates in Application Files."}
          </p>
        )}

      </section>

    </main>
  );
}



