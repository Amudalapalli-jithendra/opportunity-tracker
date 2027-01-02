import { useEffect, useState } from "react";

type Point = {
  label: string;
  count: number;
};



type Analytics = {
  total: number;
  submitted: number;
  interviews: number;
  offers: number;
  rejections: number;
  interview_rate: number | null;
  offer_rate: number | null;
  rejection_rate: number | null;
  average_days_to_interview: number | null;
  interview_time_samples: number;
  undated_submitted: number;
  by_status: Point[];
  by_state: Point[];
  by_company: Point[];
  trend: Point[];
};


function BarChart({ data }: { data: Point[] }) {

  const maximum = Math.max(
    1,
    ...data.map(item => item.count)
  );

  if (
    !data.length ||
    data.every(item => item.count === 0)
  ) {

    return (
      <p className="empty">No data yet.</p>
    );
  }

  return (

    <div className="analytics-bars">

      {data.map(item => (

        <div
          className="analytics-bar-row"
          key={item.label}
        >

          <span title={item.label}>
            {item.label}
          </span>

          <div className="bar-track">

            <div
              className="bar"
              style={{
                width:
                  `${item.count / maximum * 100}%`
              }}
            />

          </div>

          <strong>{item.count}</strong>

        </div>

      ))}

    </div>
  );
}


function percent(value: number | null) {

  return value === null
    ? "—"
    : value + "%";
}


export default function AnalyticsPage() {

  const [days, setDays] = useState("0");

  const [group, setGroup] = useState("month");

  const [data, setData] =
    useState<Analytics | null>(null);

  const [error, setError] = useState("");

  useEffect(() => {

    const controller = new AbortController();

    setData(null);
    setError("");

    fetch(
      `/api/analytics?days=${days}&group=${group}`,
      {
        signal: controller.signal
      }
    )
      .then(response => {

        if (!response.ok) {

          throw new Error(
            "Unable to load analytics."
          );

        }

        return response.json();

      })
      .then(setData)
      .catch((error: Error) => {

        if (error.name !== "AbortError") {
          setError(error.message);
        }

      });

    return () => controller.abort();

  }, [days, group]);


  return (

    <main className="analytics-page">

      <div className="intro analytics-intro">

        <div>

          <h1>Analytics</h1>

          <p>
            Understand your application performance.
          </p>

        </div>

        <label>

          Application period

          <select
            value={days}
            onChange={e => setDays(e.target.value)}
          >

            <option value="0">All time</option>

            <option value="30">Last 30 days</option>

            <option value="90">Last 90 days</option>

            <option value="365">Last year</option>

          </select>

        </label>

      </div>

      {error && (

        <div className="alert" role="alert">

          {error}

        </div>

      )}

      {!data && !error && (

        <p>Loading analytics...</p>

      )}

      {data && (

        <>

          {/* Key Performance Metrics */}

          <div className="analytics-metrics">

            {[
              [
                "Submitted applications",
                data.submitted
              ],

              [
                "Interview rate",
                percent(data.interview_rate)
              ],

              [
                "Offer rate",
                percent(data.offer_rate)
              ],

              [
                "Rejection rate",
                percent(data.rejection_rate)
              ]

            ].map(([label, value]) => (

              <div className="metric" key={label}>

                <span>{label}</span>

                <strong>{value}</strong>

              </div>

            ))}

          </div>


          {/* Average Interview Response Time */}

          <section className="panel analytics-timing">

            <h2>Average days to recorded interview</h2>

            <strong>

              {data.average_days_to_interview === null
                ? "—"
                : data.average_days_to_interview + " days"}

            </strong>

            <p className="sub">

              Based on {data.interview_time_samples}
              {" "} application(s) with an applied date
              and recorded interview status.

            </p>

          </section>


          {/* Application Trends */}

          <section className="panel analytics-trend">

            <div className="analytics-heading">

              <div>

                <h2>Application trends</h2>

                <p className="sub">
                  Latest 12 periods with submissions.
                </p>

              </div>

              <label>

                Group by

                <select
                  value={group}
                  onChange={e =>
                    setGroup(e.target.value)
                  }
                >

                  <option value="day">Day</option>

                  <option value="week">Week</option>

                  <option value="month">Month</option>

                </select>

              </label>

            </div>

            <BarChart data={data.trend.slice(-12)} />

            {group === "week" && (

              <p className="sub">
                Dates represent the Monday
                starting each week.
              </p>

            )}

            {data.undated_submitted > 0 && (

              <p className="sub">

                {data.undated_submitted} submitted
                applications without a valid date
                are excluded from this chart.

              </p>

            )}

          </section>


          {/* Analytics Charts */}

          <div className="analytics-charts">

            <section className="panel">

              <h2>Current application statuses</h2>

              <BarChart data={data.by_status} />

            </section>

            <section className="panel">

              <h2>Submitted by state</h2>

              <BarChart data={data.by_state} />

            </section>

            <section className="panel">

              <h2>Top companies by submissions</h2>

              <BarChart data={data.by_company} />

            </section>

            <section className="panel">

              <h2>Recorded application outcomes</h2>

              <BarChart
                data={[
                  {
                    label: "Interview",
                    count: data.interviews
                  },
                  {
                    label: "Offer",
                    count: data.offers
                  },
                  {
                    label: "Rejected",
                    count: data.rejections
                  },
                ]}
              />

              <p className="sub">

                Outcomes may overlap because an
                application can reach multiple stages.

              </p>

            </section>

          </div>

          <p className="sub analytics-note">

            Rates use submitted applications as
            the denominator and count observed status
            history. Saved-only opportunities are excluded.
            Date filters use the recorded applied date.
            Interview timing uses the first recorded
            interview-status change, not the actual
            interview invitation time.

          </p>

        </>

      )}

    </main>

  );
}