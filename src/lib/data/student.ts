import { supabaseAdmin } from "@/lib/supabase/admin";
import { computeSubmissionStatus, isLateSubmission } from "@/lib/utils/submission-status";

export async function getStudentPortalSummary(classId: string, studentId: string) {
  let safeClassInfo: { id: string; class_name: string } | null = null;
  const [{ data: classRow, error: classError }, { data: studentRow, error: studentError }, { data: membership, error: membershipError }] = await Promise.all([
    supabaseAdmin.from("classes").select("id, class_name, is_archived, lifecycle_status").eq("id", classId).single(),
    supabaseAdmin.from("students").select("id, full_name, student_code").eq("id", studentId).single(),
    supabaseAdmin
      .from("class_students")
      .select("class_id, student_id")
      .eq("class_id", classId)
      .eq("student_id", studentId)
      .maybeSingle(),
  ]);

  if (classError?.message.includes("classes.lifecycle_status")) {
    const { data: fallbackClassRow, error: fallbackClassError } = await supabaseAdmin
      .from("classes")
      .select("id, class_name, is_archived")
      .eq("id", classId)
      .single();

    if (fallbackClassError || !fallbackClassRow || fallbackClassRow.is_archived) {
      throw new Error(fallbackClassError?.message ?? "Class not found");
    }
    safeClassInfo = { id: fallbackClassRow.id, class_name: fallbackClassRow.class_name };
  } else if (classError || !classRow || classRow.is_archived) {
    throw new Error(classError?.message ?? "Class not found");
  } else {
    safeClassInfo = { id: classRow.id, class_name: classRow.class_name };
  }

  if (studentError || !studentRow) {
    throw new Error(studentError?.message ?? "Student not found");
  }

  if (membershipError || !membership) {
    throw new Error(membershipError?.message ?? "Student is not enrolled in this class");
  }

  const { data: sessions, error: sessionError } = await supabaseAdmin
    .from("class_sessions")
    .select("id, session_no, title, class_date, deadline_at, homework_prompt")
    .eq("class_id", classId)
    .order("session_no", { ascending: true });

  if (sessionError) {
    throw new Error(sessionError.message);
  }

  const sessionIds = (sessions ?? []).map((session) => session.id);
  const { data: submissions, error: submissionError } = await supabaseAdmin
    .from("submissions")
    .select("id, class_session_id, status, text_answer, link_url, file_path, teacher_comment, submitted_at, reviewed_at")
    .eq("student_id", studentId)
    .in("class_session_id", sessionIds.length > 0 ? sessionIds : ["00000000-0000-0000-0000-000000000000"]);

  if (submissionError) {
    throw new Error(submissionError.message);
  }

  const submissionBySession = new Map((submissions ?? []).map((sub) => [sub.class_session_id, sub]));

  const cards = (sessions ?? []).map((session) => {
    const sub = submissionBySession.get(session.id) ?? null;
    const status = computeSubmissionStatus({
      deadlineAt: session.deadline_at,
      submission: sub
        ? {
            status: sub.status,
            text_answer: sub.text_answer,
            link_url: sub.link_url,
            file_path: sub.file_path,
          }
        : null,
    });

    return {
      id: session.id,
      sessionNo: session.session_no,
      title: session.title,
      classDate: session.class_date,
      deadlineAt: session.deadline_at,
      homeworkPrompt: session.homework_prompt,
      status,
      isLateTag: isLateSubmission({
        deadlineAt: session.deadline_at,
        submission: sub
          ? {
              status: sub.status,
              submitted_at: sub.submitted_at,
            }
          : null,
      }),
      submissionId: sub?.id ?? null,
      submissionStatus: sub?.status ?? null,
      teacherComment: sub?.teacher_comment ?? null,
      submittedAt: sub?.submitted_at ?? null,
      reviewedAt: sub?.reviewed_at ?? null,
    };
  });

  const notificationCutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
  const notifications = cards
    .filter((card) => card.submissionStatus === "reviewed" || card.submissionStatus === "rejected")
    .filter((card) => {
      if (!card.reviewedAt) return false;
      return new Date(card.reviewedAt).getTime() >= notificationCutoff;
    })
    .sort((a, b) => new Date(b.reviewedAt ?? 0).getTime() - new Date(a.reviewedAt ?? 0).getTime())
    .slice(0, 6);

  return {
    classRoom: safeClassInfo,
    student: studentRow,
    cards,
    notifications,
  };
}

export async function getStudentSessionDetail(classId: string, studentId: string, sessionId: string) {
  const { data: membership, error: membershipError } = await supabaseAdmin
    .from("class_students")
    .select("class_id, student_id")
    .eq("class_id", classId)
    .eq("student_id", studentId)
    .maybeSingle();

  if (membershipError || !membership) {
    return null;
  }

  const { data: sessionRow, error: sessionError } = await supabaseAdmin
    .from("class_sessions")
    .select("id, class_id, session_no, title, class_date, deadline_at, homework_prompt")
    .eq("id", sessionId)
    .single();

  if (sessionError || !sessionRow || sessionRow.class_id !== classId) {
    return null;
  }

  const { data: classRow, error: classError } = await supabaseAdmin
    .from("classes")
    .select("id, is_archived")
    .eq("id", classId)
    .single();

  if (classError || !classRow || classRow.is_archived) {
    return null;
  }

  const { data: submissionRow, error: submissionError } = await supabaseAdmin
    .from("submissions")
    .select("id, status, text_answer, link_url, file_path, teacher_comment, submitted_at, reviewed_at")
    .eq("class_session_id", sessionId)
    .eq("student_id", studentId)
    .maybeSingle();

  if (submissionError) {
    throw new Error(submissionError.message);
  }

  const status = computeSubmissionStatus({
    deadlineAt: sessionRow.deadline_at,
    submission: submissionRow
      ? {
          status: submissionRow.status,
          text_answer: submissionRow.text_answer,
          link_url: submissionRow.link_url,
          file_path: submissionRow.file_path,
        }
      : null,
  });

  return {
    session: sessionRow,
    submission: submissionRow,
    status,
    isLateTag: isLateSubmission({
      deadlineAt: sessionRow.deadline_at,
      submission: submissionRow
        ? {
            status: submissionRow.status,
            submitted_at: submissionRow.submitted_at,
          }
        : null,
    }),
    isLocked: status === "reviewed",
  };
}
