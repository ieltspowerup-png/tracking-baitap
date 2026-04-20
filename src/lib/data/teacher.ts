import { supabaseAdmin } from "@/lib/supabase/admin";
import { computeSubmissionStatus, isLateSubmission } from "@/lib/utils/submission-status";

export async function listTeacherClasses(teacherId: string) {
  const { data, error } = await supabaseAdmin
    .from("classes")
    .select("id, class_name, start_date, is_archived, lifecycle_status")
    .eq("teacher_id", teacherId)
    .eq("is_archived", false)
    .order("start_date", { ascending: false });

  if (error) {
    if (error.message.includes("classes.lifecycle_status")) {
      const { data: fallback, error: fallbackError } = await supabaseAdmin
        .from("classes")
        .select("id, class_name, start_date, is_archived")
        .eq("teacher_id", teacherId)
        .eq("is_archived", false)
        .order("start_date", { ascending: false });

      if (fallbackError) {
        throw new Error(fallbackError.message);
      }

      return (fallback ?? []).map((item) => ({
        ...item,
        lifecycle_status: "active",
      }));
    }

    throw new Error(error.message);
  }

  return data ?? [];
}

export async function listTeacherClassSessions(classId: string, teacherId: string) {
  const { data: classRow, error: classError } = await supabaseAdmin
    .from("classes")
    .select("id, class_name, teacher_id, is_archived, lifecycle_status")
    .eq("id", classId)
    .single();

  if (classError?.message.includes("classes.lifecycle_status")) {
    const { data: fallbackClassRow, error: fallbackClassError } = await supabaseAdmin
      .from("classes")
      .select("id, class_name, teacher_id, is_archived")
      .eq("id", classId)
      .single();

    if (
      fallbackClassError ||
      !fallbackClassRow ||
      fallbackClassRow.teacher_id !== teacherId ||
      fallbackClassRow.is_archived
    ) {
      return { classRoom: null, sessions: [] };
    }

    const { data: sessions, error: sessionError } = await supabaseAdmin
      .from("class_sessions")
      .select("id, session_no, title, class_date, deadline_at")
      .eq("class_id", classId)
      .order("session_no", { ascending: true });

    if (sessionError) {
      throw new Error(sessionError.message);
    }

    const { data: statsRows, error: statsError } = await supabaseAdmin
      .from("v_dashboard_session")
      .select("class_session_id, submitted_count, pending_count, reviewed_count")
      .eq("class_id", classId);

    if (statsError) {
      throw new Error(statsError.message);
    }

    const statsMap = new Map((statsRows ?? []).map((row) => [row.class_session_id, row]));

    return {
      classRoom: { ...fallbackClassRow, lifecycle_status: "active" },
      sessions: (sessions ?? []).map((session) => ({
        ...session,
        submitted_count: Number(statsMap.get(session.id)?.submitted_count ?? 0),
        pending_count: Number(statsMap.get(session.id)?.pending_count ?? 0),
        reviewed_count: Number(statsMap.get(session.id)?.reviewed_count ?? 0),
      })),
    };
  }

  if (classError || !classRow || classRow.teacher_id !== teacherId || classRow.is_archived) {
    return { classRoom: null, sessions: [] };
  }

  const { data: sessions, error: sessionError } = await supabaseAdmin
    .from("class_sessions")
    .select("id, session_no, title, class_date, deadline_at")
    .eq("class_id", classId)
    .order("session_no", { ascending: true });

  if (sessionError) {
    throw new Error(sessionError.message);
  }

  const { data: statsRows, error: statsError } = await supabaseAdmin
    .from("v_dashboard_session")
    .select("class_session_id, submitted_count, pending_count, reviewed_count")
    .eq("class_id", classId);

  if (statsError) {
    throw new Error(statsError.message);
  }

  const statsMap = new Map((statsRows ?? []).map((row) => [row.class_session_id, row]));

  return {
    classRoom: classRow,
    sessions: (sessions ?? []).map((session) => ({
      ...session,
      submitted_count: Number(statsMap.get(session.id)?.submitted_count ?? 0),
      pending_count: Number(statsMap.get(session.id)?.pending_count ?? 0),
      reviewed_count: Number(statsMap.get(session.id)?.reviewed_count ?? 0),
    })),
  };
}

export async function getTeacherSessionSubmissions(classId: string, sessionId: string, teacherId: string) {
  const { classRoom, sessions } = await listTeacherClassSessions(classId, teacherId);
  if (!classRoom) {
    return { classRoom: null, session: null, submissions: [] };
  }

  const session = sessions.find((item) => item.id === sessionId) ?? null;
  if (!session) {
    return { classRoom, session: null, submissions: [] };
  }

  const { data: classStudents, error: classStudentsError } = await supabaseAdmin
    .from("class_students")
    .select("student_id, students(id, full_name, student_code)")
    .eq("class_id", classId);

  if (classStudentsError) {
    throw new Error(classStudentsError.message);
  }

  const { data: submissionRows, error: submissionError } = await supabaseAdmin
    .from("submissions")
    .select(
      "id, student_id, status, text_answer, link_url, file_path, submitted_at, reviewed_at, teacher_comment, reviewed_by",
    )
    .eq("class_session_id", sessionId);

  if (submissionError) {
    throw new Error(submissionError.message);
  }

  const submissionMap = new Map((submissionRows ?? []).map((sub) => [sub.student_id, sub]));

  const submissions = (classStudents ?? []).map((row) => {
    const sub = submissionMap.get(row.student_id) ?? null;
    const studentInfo = Array.isArray(row.students) ? row.students[0] : row.students;
    const computedStatus = computeSubmissionStatus({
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
      studentId: row.student_id,
      fullName: (studentInfo as { full_name?: string } | null)?.full_name ?? "Unknown",
      studentCode: (studentInfo as { student_code?: string } | null)?.student_code ?? "-",
      submissionId: sub?.id ?? null,
      textAnswer: sub?.text_answer ?? null,
      linkUrl: sub?.link_url ?? null,
      filePath: sub?.file_path ?? null,
      status: computedStatus,
      isLateTag: isLateSubmission({
        deadlineAt: session.deadline_at,
        submission: sub
          ? {
              status: sub.status,
              submitted_at: sub.submitted_at,
            }
          : null,
      }),
      teacherComment: sub?.teacher_comment ?? null,
      submittedAt: sub?.submitted_at ?? null,
      reviewedAt: sub?.reviewed_at ?? null,
    };
  });

  return {
    classRoom,
    session,
    submissions,
  };
}

export async function getTeacherClassStatusBoard(classId: string, teacherId: string) {
  const { classRoom, sessions } = await listTeacherClassSessions(classId, teacherId);
  if (!classRoom) {
    return { classRoom: null, sessions: [], rows: [] };
  }

  const { data: classStudents, error: classStudentsError } = await supabaseAdmin
    .from("class_students")
    .select("student_id, students(id, full_name, student_code)")
    .eq("class_id", classId);

  if (classStudentsError) {
    throw new Error(classStudentsError.message);
  }

  const sessionIds = sessions.map((session) => session.id);
  const { data: submissionRows, error: submissionError } = await supabaseAdmin
    .from("submissions")
    .select("student_id, class_session_id, status, text_answer, link_url, file_path")
    .in("class_session_id", sessionIds.length > 0 ? sessionIds : ["00000000-0000-0000-0000-000000000000"]);

  if (submissionError) {
    throw new Error(submissionError.message);
  }

  const submissionMap = new Map((submissionRows ?? []).map((sub) => [`${sub.student_id}:${sub.class_session_id}`, sub]));

  const rows = (classStudents ?? []).map((studentRow) => {
    const studentInfo = Array.isArray(studentRow.students) ? studentRow.students[0] : studentRow.students;
    const cells = sessions.map((session) => {
      const key = `${studentRow.student_id}:${session.id}`;
      const sub = submissionMap.get(key) ?? null;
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
        sessionId: session.id,
        status,
      };
    });

    return {
      studentId: studentRow.student_id,
      fullName: (studentInfo as { full_name?: string } | null)?.full_name ?? "Unknown",
      studentCode: (studentInfo as { student_code?: string } | null)?.student_code ?? "-",
      cells,
    };
  });

  return {
    classRoom,
    sessions,
    rows,
  };
}
