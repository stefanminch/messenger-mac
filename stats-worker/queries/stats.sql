-- Last 30 days: opens, distinct active installs, newly registered installs.
SELECT
  day,
  SUM(event = 'app_started') AS opens,
  COUNT(DISTINCT CASE WHEN event = 'app_started' THEN install_hash END) AS active_installs,
  COUNT(DISTINCT CASE WHEN event = 'install_registered' THEN install_hash END) AS new_installs
FROM events
WHERE day >= date('now', '-30 days')
GROUP BY day
ORDER BY day DESC;

-- All time.
SELECT
  (SELECT COUNT(*) FROM (SELECT DISTINCT day, install_hash FROM events WHERE event = 'install_registered')) AS total_installs,
  (SELECT COUNT(*) FROM events WHERE event = 'app_started') AS total_opens;

-- App versions in use, last 7 days (distinct installs per day, summed).
SELECT app_version, COUNT(*) AS install_days
FROM (SELECT DISTINCT day, install_hash, app_version FROM events WHERE event = 'app_started' AND day >= date('now', '-7 days'))
GROUP BY app_version
ORDER BY install_days DESC;
