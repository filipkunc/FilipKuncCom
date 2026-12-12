WITH deletions AS (
 SELECT *,row_number() OVER (ORDER BY ts) AS n FROM capture_calls
 WHERE name='TraceGLAPI::glDeleteSemaphoresEXT'
), slow AS (
 SELECT *,lag(n) OVER (ORDER BY ts) AS previous_slow_n
 FROM deletions WHERE dur>10000000
)
SELECT d.n AS deletion_number,d.n-d.previous_slow_n AS deletions_since_last,
  round(d.dur/1e6,3) AS deletion_ms,p.name AS enclosing_slice,
  round(p.dur/1e6,3) AS enclosing_ms
FROM slow d LEFT JOIN slice p ON p.id=d.parent_id ORDER BY d.ts;
