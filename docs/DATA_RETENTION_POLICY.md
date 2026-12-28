# HOSTELOS — Data Retention Policy

This policy defines retention defaults, legal-hold handling and deletion
procedures. The institution must confirm final durations with counsel (open
decision O-07). Values are configurable per institution via
`system_settings.retention_days`, `notification_retention_days`,
`audit_retention_days`, `evidence_retention_days` (planned columns).

## 1. Retention schedule (defaults)

| Data class | Tables | Retention | After retention |
| --- | --- | --- | --- |
| Movement & request records | `exit_requests`, `movement_events` | 3 years (1095 days) after the request reaches a terminal state (`RETURNED`/`REJECTED`/`CANCELLED`), configurable | Hard-deleted by scheduled job in batches (or anonymised where required), recorded in an audit summary row |
| Correction records | `correction_requests` | Same as the linked request + 1 year | Deleted with batch; audit references kept |
| Administrative audit logs | `administrative_audit_logs` | 5 years | Archived (encrypted export) then purged |
| Login/security events | audit log entries with `auth.*` | 1 year (may be extended 5 years) | Purged |
| In-app notifications | `notifications` | 180 days from creation (read or unread) | Purged |
| Evidence photos (if enabled) | Storage bucket `evidence/` (Phase 3) | 90 days after request closure, or immediately on student withdrawal before review | Object deleted; request flag `has_photo_evidence` remains without the file |
| Hostel announcements | `hostel_announcements` | While active + 2 years | Purged |
| Complaints / maintenance / visitor records (Phase 3) | `complaints`, `maintenance_requests`, `visitor_records` | 2 years after closure | Purged |
| User preferences | `user_preferences` | Account lifetime + 30 days | Deleted with account |
| Account/profile | `profiles`, `students`, `wardens` | Account lifetime; student academic record per institution policy | Anonymised or deactivated by institution procedure |
| Demo data | Browser `localStorage` (`hostelos.demo.db.v1`) | Until cleared by user / browser / seed version change | Cleared locally; never sent to a server |

## 2. Legal hold & disputes

- If a request or account is subject to a dispute, grievance or legal hold
  (flagged by the institution outside the app or via an audit note), retention
  jobs must skip linked rows until the hold is released in writing.
- Append-only audit guarantees records cannot be altered; deletion only occurs
  through the retention job after the retention period and only for non-held
  rows.

## 3. Deletion mechanics (production)

- Retention jobs run as scheduled server-side functions (pg_cron or Vercel
  cron with service-role key, never from the client) and are logged.
- Deletion is idempotent and batched; each run writes a summary audit record
  with counts (no PII in metadata).
- Account closure: profiles set to `inactive` immediately (access revoked);
  data follows the retention schedule above.
- Storage lifecycle rules mirror database retention for evidence photos.

## 4. Backups

- Supabase managed backups follow the plan's retention window. Backups are
  subject to the same confidentiality; restored data must have retention jobs
  re-run to avoid resurrecting expired records.
- Restore drills are performed before production launch and after major
  schema changes (Phase 4), documented in `DEPLOYMENT_GUIDE.md`.

## 5. Rights handling

- **Access:** students see their profile and full movement history in-app.
  Additional access requests are handled by the institution's grievance
  officer using audit-logged super-admin access.
- **Correction:** through `correction_requests`; original values remain
  visible alongside the corrected overlay and audit trail.
- **Erasure:** where legally applicable, handled by the institution; audit
  logs may be retained as required by law/legitimate use with metadata
  minimised.

## 6. Review

Retention periods are reviewed annually by the institution and on any change
in applicable law. Changes are recorded in `DECISIONS.md` and
`RELEASE_NOTES.md`, and the privacy notice updated.
