-- 1. How many opportunities are in each application stage?
SELECT status, COUNT(*) AS total
FROM applications GROUP BY status ORDER BY total DESC;

-- 2. Which states contain the most saved or active opportunities?
SELECT state, COUNT(*) AS opportunities
FROM applications
WHERE status IN ('Saved','Applied','Assessment','Interview')
GROUP BY state ORDER BY opportunities DESC, state;

-- 3. Which employers have multiple opportunities?
SELECT c.name, COUNT(*) AS applications
FROM applications a JOIN companies c ON c.id = a.company_id
GROUP BY c.id, c.name
HAVING COUNT(*) > 1
ORDER BY applications DESC, c.name;

-- 4. How many records reached assessment/interview/offer?
-- Track stage transitions, not just the current status.
SELECT
    COUNT(DISTINCT a.id) AS submitted,
    COUNT(DISTINCT CASE WHEN h.new_status IN ('Assessment','Interview','Offer')
                       THEN a.id END) AS reached_later_stage,
    ROUND(100.0 * COUNT(DISTINCT CASE WHEN h.new_status IN ('Assessment','Interview','Offer')
                                      THEN a.id END) / NULLIF(COUNT(DISTINCT a.id),0),1) AS progression_pct
FROM applications a
LEFT JOIN status_history h ON h.application_id = a.id
WHERE a.applied_date IS NOT NULL;

-- 5. Show the timeline for a single application.
SELECT c.name, a.job_title, h.old_status, h.new_status, h.changed_at
FROM status_history h JOIN applications a ON a.id=h.application_id
JOIN companies c ON c.id=a.company_id
WHERE a.id=1 ORDER BY h.id;
