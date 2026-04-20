"use server";

import { redirect } from "next/navigation";

import { ensureAdminUser } from "@/lib/actions/_helpers";
import { supabaseAdmin } from "@/lib/supabase/admin";

function encode(message: string) {
  return encodeURIComponent(message);
}

export async function createTeacherAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!fullName || !email || !password) {
    redirect("/admin/teachers?error=" + encode("Full name, email, and password are required."));
  }

  if (password.length < 8) {
    redirect("/admin/teachers?error=" + encode("Password must be at least 8 characters."));
  }

  const { data: createdUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (createError || !createdUser.user) {
    redirect("/admin/teachers?error=" + encode(createError?.message ?? "Failed to create teacher account."));
  }

  const { error: profileError } = await supabaseAdmin.from("profiles").insert({
    id: createdUser.user.id,
    role: "teacher",
    full_name: fullName,
  });

  if (profileError) {
    await supabaseAdmin.auth.admin.deleteUser(createdUser.user.id);
    redirect("/admin/teachers?error=" + encode(profileError.message));
  }

  await supabaseAdmin.from("teacher_password_snapshots").upsert({
    teacher_id: createdUser.user.id,
    latest_password: password,
    updated_at: new Date().toISOString(),
  });

  redirect("/admin/teachers?success=" + encode("Teacher account created."));
}

export async function resetTeacherPasswordAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const teacherId = String(formData.get("teacher_id") ?? "").trim();
  const teacherAccount = String(formData.get("teacher_account") ?? "").trim();
  const password = String(formData.get("new_password") ?? "");

  if (!teacherId || !password) {
    redirect("/admin/students?error=" + encode("Teacher and new password are required."));
  }

  if (password.length < 8) {
    redirect("/admin/students?error=" + encode("New password must be at least 8 characters."));
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("id, role")
    .eq("id", teacherId)
    .single();

  if (profileError || !profile || profile.role !== "teacher") {
    redirect("/admin/students?error=" + encode("Teacher not found."));
  }

  const { error } = await supabaseAdmin.auth.admin.updateUserById(teacherId, { password });
  if (error) {
    redirect("/admin/students?error=" + encode(error.message));
  }

  await supabaseAdmin.from("teacher_password_snapshots").upsert({
    teacher_id: teacherId,
    latest_password: password,
    updated_at: new Date().toISOString(),
  });

  if (teacherAccount) {
    redirect(
      `/admin/students?success=${encode("Teacher password updated.")}&credential_account=${encode(
        teacherAccount,
      )}&credential_value=${encode(password)}`,
    );
  }

  redirect("/admin/teachers?success=" + encode("Teacher password reset successfully."));
}

export async function deleteTeacherAction(formData: FormData): Promise<void> {
  const admin = await ensureAdminUser();
  const teacherId = String(formData.get("teacher_id") ?? "").trim();
  const fromMembers = String(formData.get("from_members") ?? "").trim() === "1";
  const teacherAccount = String(formData.get("teacher_account") ?? "").trim();

  const errorBase = fromMembers ? "/admin/students?error=" : "/admin/teachers?error=";
  const successBase = fromMembers ? "/admin/students?success=" : "/admin/teachers?success=";

  if (!teacherId) {
    redirect(errorBase + encode("Teacher is required."));
  }

  if (teacherId === admin.id) {
    redirect(errorBase + encode("You cannot delete your own admin account."));
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("id, role")
    .eq("id", teacherId)
    .single();

  if (profileError || !profile || profile.role !== "teacher") {
    redirect(errorBase + encode("Teacher not found."));
  }

  const { count, error: countError } = await supabaseAdmin
    .from("classes")
    .select("*", { count: "exact", head: true })
    .eq("teacher_id", teacherId);

  if (countError) {
    redirect(errorBase + encode(countError.message));
  }

  if ((count ?? 0) > 0) {
    redirect(errorBase + encode("Cannot delete teacher who is assigned to classes."));
  }

  const { error } = await supabaseAdmin.auth.admin.deleteUser(teacherId);
  if (error) {
    redirect(errorBase + encode(error.message));
  }

  if (fromMembers && teacherAccount) {
    redirect(
      `${successBase}${encode("Teacher deleted.")}&credential_account=${encode(teacherAccount)}&credential_value=${encode(
        "deleted",
      )}`,
    );
  }

  redirect(successBase + encode("Teacher deleted."));
}
