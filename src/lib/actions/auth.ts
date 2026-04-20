"use server";

import { redirect } from "next/navigation";

import { clearStudentSession, setStudentSession } from "@/lib/auth/student-session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function loginErrorRedirect(message: string): never {
  redirect(`/login?error=${encodeURIComponent(message)}`);
}

function studentLoginErrorRedirect(message: string): never {
  redirect(`/student/login?error=${encodeURIComponent(message)}`);
}

export async function loginAdminTeacherAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    loginErrorRedirect("Email and password are required.");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    loginErrorRedirect(error.message);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    loginErrorRedirect("Invalid login session.");
  }

  const userId = user.id;

  const { data: profile } = await supabaseAdmin.from("profiles").select("role").eq("id", userId).single();

  if (!profile) {
    await supabase.auth.signOut();
    loginErrorRedirect("No role assigned for this account.");
  }

  const role = profile.role;

  if (role === "admin") {
    redirect("/admin/dashboard");
  }

  if (role === "teacher") {
    redirect("/teacher/classes");
  }

  await supabase.auth.signOut();
  loginErrorRedirect("Only admin/teacher can use this login.");
}

export async function logoutAdminTeacherAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function loginStudentAction(formData: FormData): Promise<void> {
  const studentCode = String(formData.get("student_code") ?? "").trim();
  const pin = String(formData.get("pin") ?? "").trim();

  if (!studentCode || !pin) {
    studentLoginErrorRedirect("Student code and PIN are required.");
  }

  const { data, error } = await supabaseAdmin.rpc("student_login", {
    p_student_code: studentCode,
    p_pin: pin,
  });

  if (error || !data || data.length === 0) {
    studentLoginErrorRedirect("Invalid student_code or PIN.");
  }

  const row = data[0] as { student_id: string; class_id: string };
  await setStudentSession(row.student_id, row.class_id);
  redirect("/student/portal");
}

export async function logoutStudentAction(): Promise<void> {
  await clearStudentSession();
  redirect("/student/login");
}
