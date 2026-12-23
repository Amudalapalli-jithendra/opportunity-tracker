"""Populate a new local database from the fictional sample CSV."""
import argparse
import csv
import sqlite3
from pathlib import Path
from main import ROOT, DEFAULT_DB, initialize



def seed(path: Path):
    initialize(path)
    with sqlite3.connect(path) as conn:
        conn.execute("PRAGMA foreign_keys=ON")
        if conn.execute("SELECT COUNT(*) FROM applications").fetchone()[0]:
            print("Database already contains applications; no sample data added.")
            return
        for r in csv.DictReader((ROOT / "data" / "sample_applications.csv").open(encoding="utf-8")):
            conn.execute("INSERT INTO companies(name) VALUES (?) ON CONFLICT(name) DO NOTHING", (r["company"],))
            company = conn.execute("SELECT id FROM companies WHERE name=? COLLATE NOCASE", (r["company"],)).fetchone()[0]
            id = conn.execute("""INSERT INTO applications(company_id,job_title,city,state,status,applied_date,job_url,notes)
                            VALUES (?,?,?,?,?,?,?,?)""", (company, r["job_title"], r["city"], r["state"], r["status"],
                              r["applied_date"] or None, r["job_url"], r["notes"])).lastrowid
            if r["status"] not in ("Saved", "Applied") and r["applied_date"]:
                conn.execute("INSERT INTO status_history(application_id,new_status,changed_at) VALUES (?,?,?)",
                             (id, "Applied", r["applied_date"] + " 09:00:00"))
                conn.execute("INSERT INTO status_history(application_id,old_status,new_status) VALUES (?,?,?)",
                             (id, "Applied", r["status"]))
            else:
                conn.execute("INSERT INTO status_history(application_id,new_status) VALUES (?,?)", (id, r["status"]))
    print(f"Sample database created: {path}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--db", type=Path, default=DEFAULT_DB)
    seed(parser.parse_args().db)
