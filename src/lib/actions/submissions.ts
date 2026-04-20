"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ensureTeacherUser } from "@/lib/actions/_helpers";
import { requireStudent } from "@/lib/auth/guards";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { hasSubmissionContent } from "@/lib/utils/submission-status";

function safeFilename(filename: string): string {
  return filename.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export async function submitHomeworkAction(formData: FormData): Promise<void> {
  const studentSession = await requireStudent();

  const classSessionId = String(formData.get("class_session_id") ?? "").trim();
  const textAnswer = String(formData.get("text_answer") ?? "").trim();
  const linkUrl = String(formData.get("link_url") ?? "").trim();
  const uploadedFile = formData.get("file") as File | null;

  if (!classSessionId) {
    redirect("/student/portal?error=Missing%20session");
  }

  const { data: sessionRow, error: sessionError } = await supabaseAdmin
    .from("class_sessions")
    .select("id, class_id")
    .eq("id", classSessionId)
    .single();

  if (sessionError || !sessionRow || sessionRow.class_id !== studentSession.classId) {
    redirect("/student/portal?error=Session%20not%20found");
  }

  const { data: classRowForStudent, error: classRowForStudentError } = await supabaseAdmin
    .from("classes")
    .select("id, is_archived")
    .eq("id", studentSession.classId)
    .single();

  if (classRowForStudentError || !classRowForStudent || classRowForStudent.is_archived) {
    redirect("/student/portal?error=This%20class%20is%20archived");
  }

  const { data: membership, error: membershipError } = await supabaseAdmin
    .from("class_students")
    .select("class_id, student_id")
    .eq("class_id", studentSession.classId)
    .eq("student_id", studentSession.studentId)
    .maybeSingle();

  if (membershipError || !membership) {
    redirect("/student/portal?error=Student%20is%20not%20enrolled%20in%20this%20class");
  }

  const { data: existing, error: existingError } = await supabaseAdmin
    .from("submissions")
    .select("id, status, file_path, text_answer, link_url")
    .eq("class_session_id", classSessionId)
    .eq("student_id", studentSession.studentId)
    .maybeSingle();

  if (existingError) {
    redirect(`/student/portal/session/${classSessionId}?error=${encodeURIComponent(existingError.message)}`);
  }

  if (existing?.status === "reviewed") {
    redirect(`/student/portal/session/${classSessionId}?error=Submission%20already%20reviewed%20and%20locked`);
  }

  let filePath = existing?.file_path ?? null;

  if (uploadedFile && uploadedFile.size > 0) {
    const sanitized = safeFilename(uploadedFile.name || "submission.bin");
    const timestamp = Date.now();
    filePath = `${studentSession.classId}/${classSessionId}/${studentSession.studentId}/${timestamp}-${sanitized}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from("homework-files")
      .upload(filePath, uploadedFile, { upsert: true, contentType: uploadedFile.type || undefined });

    if (uploadError) {
      redirect(`/student/portal/session/${classSessionId}?error=${encodeURIComponent(uploadError.message)}`);
    }
  }

  const candidate = {
    text_answer: textAnswer || null,
    link_url: linkUrl || null,
    file_path: filePath,
  };

  if (!hasSubmissionContent(candidate)) {
    redirect(`/student/portal/session/${classSessionId}?error=Please%20provide%20text,%20link%20or%20file`);
  }

  const payload = {
    class_session_id: classSessionId,
    student_id: studentSession.studentId,
    text_answer: candidate.text_answer,
    link_url: candidate.link_url,
    file_path: candidate.file_path,
    status: "submitted",
    submitted_at: new Date().toISOString(),
    teacher_comment: null,
    reviewed_at: null,
    reviewed_by: null,
  };

  const { error: saveError } = await supabaseAdmin
    .from("submissions")
    .upsert(payload, { onConflict: "class_session_id,student_id" });

  if (saveError) {
    redirect(`/student/portal/session/${classSessionId}?error=${encodeURIComponent(saveError.message)}`);
  }

  revalidatePath("/student/portal");
  revalidatePath(`/student/portal/session/${classSessionId}`);
  redirect(`/student/portal/session/${classSessionId}?success=Submission%20saved`);
}

export async function reviewSubmissionAction(formData: FormData): Promise<void> {
  const teacher = await ensureTeacherUser();

  const submissionId = String(formData.get("submission_id") ?? "").trim();
  const classId = String(formData.get("class_id") ?? "").trim();
  const classSessionId = String(formData.get("class_session_id") ?? "").trim();
  const teacherComment = String(formData.get("teacher_comment") ?? "").trim();

  if (!submissionId || !classId || !classSessionId) {
    redirect("/teacher/classes?error=Missing%20submission%20payload");
  }

  const { data: classRow, error: classError } = await supabaseAdmin
    .from("classes")
    .select("id, teacher_id, is_archived")
    .eq("id", classId)
    .single();

  if (classError || !classRow || classRow.teacher_id !== teacher.id || classRow.is_archived) {
    redirect("/teacher/classes?error=Unauthorized%20class%20access");
  }

  const { data: sessionRow, error: sessionError } = await supabaseAdmin
    .from("class_sessions")
    .select("id, class_id")
    .eq("id", classSessionId)
    .single();

  if (sessionError || !sessionRow || sessionRow.class_id !== classId) {
    redirect("/teacher/classes?error=Session%20does%20not%20belong%20to%20class");
  }

  const { error: updateError } = await supabaseAdmin
    .from("submissions")
    .update({
      status: "reviewed",
      teacher_comment: teacherComment || null,
      reviewed_at: new Date().toISOString(),
      reviewed_by: teacher.id,
    })
    .eq("id", submissionId)
    .eq("class_session_id", classSessionId);

  if (updateError) {
    redirect(`/teacher/classes/${classId}/sessions/${classSessionId}?error=${encodeURIComponent(updateError.message)}`);
  }

  revalidatePath(`/teacher/classes/${classId}/sessions/${classSessionId}`);
  revalidatePath("/teacher/classes");
  redirect(`/teacher/classes/${classId}/sessions/${classSessionId}?success=Submission%20reviewed`);
}

export async function rejectSubmissionAction(formData: FormData): Promise<void> {
  const teacher = await ensureTeacherUser();

  const submissionId = String(formData.get("submission_id") ?? "").trim();
  const classId = String(formData.get("class_id") ?? "").trim();
  const classSessionId = String(formData.get("class_session_id") ?? "").trim();
  const teacherComment = String(formData.get("teacher_comment") ?? "").trim();

  if (!submissionId || !classId || !classSessionId) {
    redirect("/teacher/classes?error=Missing%20submission%20payload");
  }

  const { data: classRow, error: classError } = await supabaseAdmin
    .from("classes")
    .select("id, teacher_id, is_archived")
    .eq("id", classId)
    .single();

  if (classError || !classRow || classRow.teacher_id !== teacher.id || classRow.is_archived) {
    redirect("/teacher/classes?error=Unauthorized%20class%20access");
  }

  const { data: sessionRow, error: sessionError } = await supabaseAdmin
    .from("class_sessions")
    .select("id, class_id")
    .eq("id", classSessionId)
    .single();

  if (sessionError || !sessionRow || sessionRow.class_id !== classId) {
    redirect("/teacher/classes?error=Session%20does%20not%20belong%20to%20class");
  }

  const { error: updateError } = await supabaseAdmin
    .from("submissions")
    .update({
      status: "rejected",
      teacher_comment: teacherComment || "Please revise and resubmit.",
      reviewed_at: new Date().toISOString(),
      reviewed_by: teacher.id,
    })
    .eq("id", submissionId)
    .eq("class_session_id", classSessionId);

  if (updateError) {
    redirect(`/teacher/classes/${classId}/sessions/${classSessionId}?error=${encodeURIComponent(updateError.message)}`);
  }

  revalidatePath(`/teacher/classes/${classId}/sessions/${classSessionId}`);
  revalidatePath("/teacher/classes");
  redirect(`/teacher/classes/${classId}/sessions/${classSessionId}?success=Submission%20rejected`);
}
