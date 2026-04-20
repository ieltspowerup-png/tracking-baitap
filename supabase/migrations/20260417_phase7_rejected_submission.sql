-- Phase 7: support rejected submissions (teacher can reject, student can resubmit)

alter table submissions
  drop constraint if exists submissions_status_check;

alter table submissions
  add constraint submissions_status_check check (status in ('pending', 'submitted', 'reviewed', 'rejected'));
