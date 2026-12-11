-- Distance symmetry lets us use the first member of each zero-distance class.
-- Independent exhaustive search over actual input exemplars.
WITH unique_ids AS (
 SELECT DISTINCT a AS id FROM distances x
 WHERE NOT EXISTS (SELECT 1 FROM distances y WHERE y.a=x.a AND y.b<y.a AND y.d<1e-8)
), triples AS (
 SELECT a.id AS i,b.id AS j,c.id AS k FROM unique_ids a
 JOIN unique_ids b ON b.id>a.id JOIN unique_ids c ON c.id>b.id
)
SELECT i,j,k,sum(min(p.d,q.d,r.d)) AS cost
FROM triples CROSS JOIN unique_ids u
JOIN distances p ON p.a=u.id AND p.b=i
JOIN distances q ON q.a=u.id AND q.b=j
JOIN distances r ON r.a=u.id AND r.b=k
GROUP BY i,j,k ORDER BY cost,i,j,k LIMIT 1;
