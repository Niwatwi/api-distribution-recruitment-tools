# ATS Setup and Import Guide

## 1. Create the ATS tables

For a fresh project, run `supabase/ats_schema.sql` once in the Supabase SQL Editor to create the ATS base schema. Then link this workspace to the project and run `supabase db push --linked` to apply the tracked workforce, access-control, and supervisor-area migrations. Do not edit an applied migration; add a new timestamped migration for later database changes.

## 2. Bootstrap the first Admin

Create and confirm the first operator account in Supabase Authentication. Set `INITIAL_ADMIN_EMAIL` to that exact email in the server environment (`.env.local` locally, or the deployment environment), restart the app, and sign in with that account. The login flow promotes it to the first active Admin only when no active Admin exists. Remove `INITIAL_ADMIN_EMAIL` after bootstrap.

Admin can invite HR and Supervisors from `/admin`. Invitations start inactive; an Admin must activate the account after the user accepts. Supervisor accounts must be assigned one area code (`K01`-`K10`). HR and Admin can use the ATS, manual upload, and workforce status controls. Supervisors can view their own area and manage its KPI targets only.

## 3. Applicant-to-employee flow

Applicants enter the ATS inbox through the public job link. HR continues the existing review, interview, offer, and hiring flow. When an application is both approved and at `Hired`, it is added once to `data_app` with status `รอลงงาน`. HR/Admin can assign its workforce role and area, then update its status (`ปกติ`, `รอลงงาน`, `สรรหา`, `แจ้งลาออก`, `ลาออก`, `เลิกจ้าง`, or `ระงับการใช้งาน`) from Dashboard. Later ATS edits do not reset HR-managed employee status.

Manual employee imports remain available from Upload and upsert on the existing `con` key. Add an optional `national_id` column (keep values as text) when indexing historical employees. ATS-created rows use `source_application_id` and a separate `con` value, so they do not overwrite manual imports.

When an applicant voluntarily provides a valid Thai national ID and separately consents to the former-employee check, the server compares its HMAC against indexed workforce records with an exit status. It stores only HMACs, never the ID in ATS application details or email. HR/Admin receive a match alert in the ATS and HR notification email; the applicant is not shown the result, and the match is a prompt for human review, not an automated hiring decision. Historical employees cannot be matched until their IDs are imported. Set `NATIONAL_ID_HMAC_SECRET` to a random server-only secret of at least 32 characters and keep it stable; changing it requires re-indexing all historical IDs. Do not send this secret to the browser or store it in a `NEXT_PUBLIC_` variable.

## 4. Import in dependency order

1. Jobs: `public/templates/ats-jobs-template.csv`
2. Candidate profiles: `public/templates/ats-candidates-template.csv`
3. Applications: `public/templates/ats-applications-template.csv`

Use UTF-8 CSV or Excel. Preserve all `*_code` columns as text. Codes are case-insensitive in the importer and should remain stable once shared between files.

## 5. Public application links and review

Run the updated `supabase/ats_schema.sql` in the Supabase SQL Editor to add the public application profile-details field, submission RPC signature, and `ats_get_public_application_notification` RPC required for HR email notifications. The script reloads the PostgREST schema cache after creating the functions. Then open an open requisition in the ATS and choose **Generate link**. The app stores only a SHA-256 hash of the random token. Copy the link immediately; generating another link rotates the token and invalidates the previous URL.

The public form submits through `ats_submit_public_application`, which accepts only an enabled, open requisition, requires privacy consent, rejects duplicate applications to the same job, and creates an admin inbox notification. Applicants cannot select or change their review status. Recruiters approve or decline from the ATS; approval moves the application to Screening.

## 6. Recruiter email workflow

Set `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `HR_RECRUITMENT_EMAIL`, and `NATIONAL_ID_HMAC_SECRET` on the server/deployment environment using `.env.example` as a guide. Verify the sender domain with Resend first. Never prefix secrets with `NEXT_PUBLIC_` or expose them in browser code. The ATS can email an applicant a validated requisition link, send interview invitations after recruiter approval, and forward an approved application to the configured HR address after the application reaches `Hired`. Recruiters can also export application details as PDF from the application record. Without the mail settings, interview appointments and application links remain usable for manual sharing, while email actions return a clear configuration error.

Applicants can provide preferred interview channels and times on the online form. Recruiters should use those preferences when selecting video, phone, or on-site format and include the meeting link or location before sending the invitation.

The public form captures a candidate's privacy consent date. Before production, link the form to API Distribution's approved privacy notice and confirm retention, access, and deletion procedures under applicable privacy law.

## Jobs template

Required: `job_code`, `title`.

Optional: `department`, `location`, `employee_type`, `area_code`, `employment_type`, `headcount`, `hiring_manager_email`, `recruiter_email`, `status`, `open_date`, `close_date`, `description`.

`status`: `open`, `on_hold`, `closed`, `cancelled`. `employment_type`: `Full-time`, `Part-time`, `Contract`, `Temporary`, `Internship`.
`employee_type`: `KOE`, `MER`, `COM`, or `BA`. `area_code`: one of the configured workforce areas, such as `K01`-`K10`.

## Candidate profile template

Required: `candidate_code`, `full_name`.

Optional: `email`, `phone`, `location`, `linkedin_url`, `portfolio_url`, `resume_url`, `primary_source`, `source_detail`, `consent_status`, `consent_date`.

`consent_status`: `not_recorded`, `consented`, `withdrawn`. Email addresses must not be duplicated across different candidate codes. Record consent only after the applicable privacy notice and lawful basis have been confirmed.

## Application template

Required: `application_code`, `candidate_code`, `job_code`.

Optional: `stage`, `source`, `owner_email`, `applied_at`, `next_action_at`, `notes`.

`stage`: `new_applicant`, `screening`, `interview`, `assessment`, `offer`, `hired`, `rejected`, `withdrawn`. Date and time values should use ISO 8601, for example `2026-10-02T09:00:00+07:00`. Candidate and job codes must already exist.

Interviews and offers are created from the application detail workflow so scheduling, approvals, and activity history stay linked to the application. Restrict admin access, compensation, CV links, and interview feedback according to company policy and applicable privacy law.
