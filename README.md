# Homework Tracker - MVP

Current status:
- Phase 1: scaffold
- Phase 2: schema/views/seed
- Phase 3: auth + route guards
- Phase 4: templates/students/create-class workflow
- Phase 5: admin dashboard + teacher review + student submissions (text/link/file/mixed)

## Environment variables (`.env.local`)
```bash
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
STUDENT_SESSION_SECRET=long_random_secret_for_student_session_hashing
```

## Migrations (run in order)
- `supabase/migrations/20260414_phase2_schema.sql`
- `supabase/migrations/20260414_phase3_student_auth.sql`
- `supabase/migrations/20260414_phase4_workflow.sql`

Run via CLI:
```bash
supabase db push
```

If CLI is unavailable, run these SQL files manually in Supabase SQL Editor in the same order.

## Seed demo data
```bash
npm run seed
```

## Run app
```bash
npm run dev
```

## Phase 5 routes
- Admin dashboard tabs: `/admin/dashboard?tab=overview|students|sessions`
- Template manager: `/admin/templates`
- Students tools: `/admin/students`
- Create class + schedule preview: `/admin/classes/new`
- Teacher classes: `/teacher/classes`
- Teacher class sessions: `/teacher/classes/[classId]`
- Teacher submission review: `/teacher/classes/[classId]/sessions/[sessionId]`
- Student session cards: `/student/portal`
- Student submission detail: `/student/portal/session/[sessionId]`

## Submission status logic
- `pending`: no submission content and not overdue
- `late`: no submission content and overdue
- `submitted`: has content and not yet reviewed
- `reviewed`: teacher marked reviewed

Late is computed dynamically from deadline + content, not only stored value.
