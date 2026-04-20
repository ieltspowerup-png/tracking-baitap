"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ensureAdminUser } from "@/lib/actions/_helpers";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { DeadlineRuleType, ScheduleType } from "@/lib/utils/schedule";

function isValidDateInput(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidTimeInput(value: string): boolean {
  return /^\d{2}:\d{2}$/.test(value);
}

function mapDeadlineRuleToDb(value: DeadlineRuleType): "days_after" | "fixed_time" {
  return value === "after_session_days" ? "days_after" : "fixed_time";
}

export async function createClassFromTemplateAction(formData: FormData): Promise<void> {
  const admin = await ensureAdminUser();
  const supabase = await createSupabaseServerClient();

  const className = String(formData.get("class_name") ?? "").trim();
  const templateId = String(formData.get("template_id") ?? "").trim();
  const teacherId = String(formData.get("teacher_id") ?? "").trim();
  const startDate = String(formData.get("start_date") ?? "").trim();
  const scheduleType = String(formData.get("schedule_type") ?? "").trim() as ScheduleType;
  const deadlineRuleType = String(formData.get("deadline_rule_type") ?? "").trim() as DeadlineRuleType;
  const deadlineDaysAfterRaw = String(formData.get("deadline_days_after") ?? "").trim();
  const deadlineFixedTime = String(formData.get("deadline_fixed_time") ?? "").trim();
  const selectedStudentIds = formData
    .getAll("student_ids")
    .map((item) => String(item).trim())
    .filter(Boolean);

  if (!className || !templateId || !teacherId || !startDate || !scheduleType || !deadlineRuleType) {
    redirect("/admin/classes/new?error=Missing%20required%20fields");
  }

  if (!isValidDateInput(startDate)) {
    redirect("/admin/classes/new?error=Invalid%20start%20date");
  }

  if (!(["246", "357", "35"] as const).includes(scheduleType)) {
    redirect("/admin/classes/new?error=Invalid%20schedule%20type");
  }

  if (!(["after_session_days", "same_day_fixed_time"] as const).includes(deadlineRuleType)) {
    redirect("/admin/classes/new?error=Invalid%20deadline%20rule");
  }

  if (selectedStudentIds.length === 0) {
    redirect("/admin/classes/new?error=Select%20at%20least%20one%20student");
  }

  const { data: templateExists, error: templateError } = await supabaseAdmin
    .from("class_templates")
    .select("id")
    .eq("id", templateId)
    .single();

  if (templateError || !templateExists) {
    redirect("/admin/classes/new?error=Template%20not%20found");
  }

  const { data: teacherExists, error: teacherError } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("id", teacherId)
    .eq("role", "teacher")
    .single();

  if (teacherError || !teacherExists) {
    redirect("/admin/classes/new?error=Teacher%20not%20found");
  }

  const { data: validStudents, error: studentError } = await supabaseAdmin
    .from("students")
    .select("id")
    .in("id", selectedStudentIds);

  if (studentError) {
    redirect(`/admin/classes/new?error=${encodeURIComponent(studentError.message)}`);
  }

  const studentIds = (validStudents ?? []).map((student) => student.id);
  if (studentIds.length === 0) {
    redirect("/admin/classes/new?error=No%20valid%20students%20selected");
  }

  let deadlineDaysAfter: number | null = null;
  let deadlineTime: string | null = null;

  if (deadlineRuleType === "after_session_days") {
    const parsed = Number(deadlineDaysAfterRaw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      redirect("/admin/classes/new?error=deadline_days_after%20must%20be%20a%20non-negative%20number");
    }
    deadlineDaysAfter = Math.floor(parsed);
  } else {
    if (!isValidTimeInput(deadlineFixedTime)) {
      redirect("/admin/classes/new?error=deadline_fixed_time%20must%20be%20HH:mm");
    }
    deadlineTime = deadlineFixedTime;
  }

  const { data: classId, error: classError } = await supabase.rpc("create_class_with_sessions", {
    p_class_name: className,
    p_template_id: templateId,
    p_teacher_id: teacherId,
    p_start_date: startDate,
    p_schedule_type: scheduleType,
    p_deadline_rule_type: mapDeadlineRuleToDb(deadlineRuleType),
    p_deadline_days_after: deadlineDaysAfter,
    p_deadline_fixed_time: deadlineTime,
    p_created_by: admin.id,
    p_student_ids: studentIds,
  });

  if (classError || !classId) {
    redirect(`/admin/classes/new?error=${encodeURIComponent(classError?.message ?? "Failed%20to%20create%20class")}`);
  }

  const { error: submissionSeedError } = await supabase.rpc("sync_empty_submissions_for_class", {
    p_class_id: classId,
  });

  if (submissionSeedError) {
    redirect(`/admin/classes/new?error=${encodeURIComponent(submissionSeedError.message)}`);
  }

  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/classes/new");
  revalidatePath("/admin/students");

  redirect(`/admin/classes/new?success=${encodeURIComponent("Class created with sessions and empty submissions")}`);
}

export async function updateClassSessionDateAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const classId = String(formData.get("class_id") ?? "").trim();
  const classSessionId = String(formData.get("class_session_id") ?? "").trim();
  const classDate = String(formData.get("class_date") ?? "").trim();

  if (!classId || !classSessionId || !classDate) {
    redirect(`/admin/classes/${classId}?tab=sessions&error=Missing%20required%20fields`);
  }

  if (!isValidDateInput(classDate)) {
    redirect(`/admin/classes/${classId}?tab=sessions&error=Invalid%20class%20date`);
  }

  const { data: sessionRow, error: sessionError } = await supabaseAdmin
    .from("class_sessions")
    .select("id, class_id")
    .eq("id", classSessionId)
    .single();

  if (sessionError || !sessionRow || sessionRow.class_id !== classId) {
    redirect(`/admin/classes/${classId}?tab=sessions&error=Session%20not%20found`);
  }

  const { data: classRow, error: classError } = await supabaseAdmin
    .from("classes")
    .select("id, deadline_rule_type, deadline_days_after, deadline_fixed_time")
    .eq("id", classId)
    .single();

  if (classError || !classRow) {
    redirect(`/admin/classes/${classId}?tab=sessions&error=Class%20not%20found`);
  }

  let nextDeadlineAt = "";
  if (classRow.deadline_rule_type === "days_after") {
    const days = Number(classRow.deadline_days_after ?? 0);
    const deadlineDate = new Date(`${classDate}T23:59:00`);
    deadlineDate.setDate(deadlineDate.getDate() + days);
    nextDeadlineAt = deadlineDate.toISOString();
  } else {
    const fixedTime = classRow.deadline_fixed_time ?? "22:00:00";
    nextDeadlineAt = new Date(`${classDate}T${fixedTime}`).toISOString();
  }

  const { error: updateError } = await supabaseAdmin
    .from("class_sessions")
    .update({
      class_date: classDate,
      deadline_at: nextDeadlineAt,
    })
    .eq("id", classSessionId)
    .eq("class_id", classId);

  if (updateError) {
    redirect(`/admin/classes/${classId}?tab=sessions&error=${encodeURIComponent(updateError.message)}`);
  }

  revalidatePath(`/admin/classes/${classId}`);
  revalidatePath("/admin/dashboard");
  redirect(`/admin/classes/${classId}?tab=sessions&success=Session%20date%20updated`);
}
