-- hygiene_findings view — 8 data-quality checks unioned for continuous monitoring.
-- SELECT * FROM public.hygiene_findings any time; fully dynamic, no refresh needed.

CREATE OR REPLACE VIEW public.hygiene_findings AS
SELECT 'H1_unattributed_writes_7d' AS check_id,
       jsonb_build_object('n', count(*)) AS detail,
       count(*)::bigint AS severity
FROM public.audit_log
WHERE actor_source = 'unknown' AND occurred_at > now() - interval '7 days'

UNION ALL

SELECT 'H2_dup_candidate_contacts' AS check_id,
       jsonb_build_object(
         'a_id', a.id, 'a_email', a.email,
         'b_id', b.id, 'b_email', b.email,
         'similarity', round(similarity(
           concat_ws(' ', a.first_name, a.last_name, a.organization),
           concat_ws(' ', b.first_name, b.last_name, b.organization)
         )::numeric, 3)
       ) AS detail,
       1::bigint
FROM public.contacts a
JOIN public.contacts b ON a.id < b.id
WHERE a.email IS DISTINCT FROM b.email
  AND similarity(
    concat_ws(' ', a.first_name, a.last_name, a.organization),
    concat_ws(' ', b.first_name, b.last_name, b.organization)
  ) > 0.75

UNION ALL

SELECT 'H3_tags_under_2_uses',
       jsonb_build_object('tag', t.name, 'is_core', t.is_core, 'uses', count(ct.*)),
       1::bigint
FROM public.tags t
LEFT JOIN public.contact_tags ct ON ct.tag_id = t.id
WHERE NOT t.is_core
GROUP BY t.name, t.is_core
HAVING count(ct.*) < 2

UNION ALL

SELECT 'H4_untagged_contacts',
       jsonb_build_object('id', c.id, 'email', c.email),
       1::bigint
FROM public.contacts c
LEFT JOIN public.contact_tags ct ON ct.contact_id = c.id
WHERE ct.tag_id IS NULL

UNION ALL

SELECT 'H5_orphaned_event_contacts',
       jsonb_build_object('event_id', ec.event_id, 'contact_id', ec.contact_id),
       1::bigint
FROM public.event_contacts ec
LEFT JOIN public.contacts c ON c.id = ec.contact_id
LEFT JOIN public.events e ON e.id = ec.event_id
WHERE c.id IS NULL OR e.id IS NULL

UNION ALL

SELECT 'H6_interaction_on_churned',
       jsonb_build_object('interaction_id', i.id, 'contact_id', i.contact_id, 'type', i.type),
       1::bigint
FROM public.interactions i
JOIN public.contacts c ON c.id = i.contact_id
WHERE c.status = 'churned' AND i.occurred_at > now() - interval '30 days'

UNION ALL

SELECT 'H7_placeholder_values',
       jsonb_build_object('id', id, 'email', email, 'organization', organization),
       1::bigint
FROM public.contacts
WHERE email ~* '(^test|@test\.|^example|@example\.|tbd|xxx)'
   OR organization ~* '^(test|tbd|n/a|example)$'
   OR notes ~* '\b(lorem|placeholder|tbd)\b'

UNION ALL

SELECT 'H8_stale_active_contact',
       jsonb_build_object('id', c.id, 'email', c.email, 'owner', c.owner),
       1::bigint
FROM public.contacts c
WHERE c.status = 'active'
  AND NOT EXISTS (
    SELECT 1 FROM public.interactions i
    WHERE i.contact_id = c.id
      AND i.occurred_at > now() - interval '180 days'
  );

GRANT SELECT ON public.hygiene_findings TO authenticated;
