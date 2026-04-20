import { supabaseAdmin } from "@/lib/supabase/admin";
import { computeSubmissionStatus } from "@/lib/utils/submission-status";

export async function getAdminClassOverview() {
  const { data, error } = await supabaseAdmin
    .from("v_dashboard_class")
    .select("*")
    .order("class_name", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}

export async function getAdminStudentsProgress(classId: string) {
  const [{ data: students, error: studentsError }, { data: sessions, error: sessionsError }] = await Promise.all([
    supabaseAdmin
      .from("class_students")
      .select("student_id, students(id, full_name, student_code)")
      .eq("class_id", classId),
    supabaseAdmin.from("class_sessions").select("id, deadline_at").eq("class_id", classId),
  ]);

  if (studentsError) {
    throw new Error(studentsError.message);
  }

  if (sessionsError) {
    throw new Error(sessionsError.message);
  }

  const sessionIds = (sessions ?? []).map((session) => session.id);
  const sessionById = new Map((sessions ?? []).map((session) => [session.id, session]));
  const { data: submissions, error: submissionsError } = await supabaseAdmin
    .from("submissions")
    .select("class_session_id, student_id, status, text_answer, link_url, file_path")
    .in("class_session_id", sessionIds.length > 0 ? sessionIds : ["00000000-0000-0000-0000-000000000000"]);

  if (submissionsError) {
    throw new Error(submissionsError.message);
  }

  const grouped = new Map<string, { submitted: number; reviewed: number; late: number; pending: number }>();
  const submissionMap = new Map<string, { status: string | null; text_answer: string | null; link_url: string | null; file_path: string | null }>();

  for (const studentRow of students ?? []) {
    grouped.set(studentRow.student_id, { submitted: 0, reviewed: 0, late: 0, pending: 0 });
  }

  for (const sub of submissions ?? []) {
    submissionMap.set(`${sub.student_id}:${sub.class_session_id}`, {
      status: sub.status,
      text_answer: sub.text_answer,
      link_url: sub.link_url,
      file_path: sub.file_path,
    });
  }

  for (const studentRow of students ?? []) {
    for (const sessionId of sessionIds) {
      const session = sessionById.get(sessionId);
      if (!session) continue;
      const sub = submissionMap.get(`${studentRow.student_id}:${sessionId}`) ?? null;
      const status = computeSubmissionStatus({
        deadlineAt: session.deadline_at,
        submission: sub,
      });

      const counter = grouped.get(studentRow.student_id);
      if (!counter) continue;
      if (status === "submitted") counter.submitted += 1;
      if (status === "reviewed") counter.reviewed += 1;
      if (status === "late") counter.late += 1;
      if (status === "pending") counter.pending += 1;
    }
  }

  return (students ?? []).map((studentRow) => {
    const info = grouped.get(studentRow.student_id) ?? { submitted: 0, reviewed: 0, late: 0, pending: 0 };
    const studentInfo = Array.isArray(studentRow.students) ? studentRow.students[0] : studentRow.students;
    return {
      studentId: studentRow.student_id,
      fullName: (studentInfo as { full_name?: string } | null)?.full_name ?? "Unknown",
      studentCode: (studentInfo as { student_code?: string } | null)?.student_code ?? "-",
      ...info,
    };
  });
}

export async function getAdminSessionProgress(classId: string) {
  const { data, error } = await supabaseAdmin
    .from("v_dashboard_session")
    .select("*")
    .eq("class_id", classId)
    .order("session_no", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}

export async function getAdminClassSessionDates(classId: string) {
  const { data, error } = await supabaseAdmin
    .from("class_sessions")
    .select("id, class_id, session_no, class_date, deadline_at")
    .eq("class_id", classId)
    .order("session_no", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}
