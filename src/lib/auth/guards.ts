import { redirect } from "next/navigation";

import { getStudentSession } from "@/lib/auth/student-session";
import { runClassArchiveMaintenance } from "@/lib/data/maintenance";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AppRole = "admin" | "teacher";

type AppProfile = {
  id: string;
  role: AppRole;
  full_name: string;
};

export async function getCurrentUserProfile(): Promise<AppProfile | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data } = await supabaseAdmin
    .from("profiles")
    .select("id, role, full_name")
    .eq("id", user.id)
    .single();

  if (!data || (data.role !== "admin" && data.role !== "teacher")) {
    return null;
  }

  return data as AppProfile;
}

export async function requireRole(role: AppRole) {
  await runClassArchiveMaintenance();
  const profile = await getCurrentUserProfile();
  if (!profile || profile.role !== role) {
    redirect("/login");
  }
  return profile;
}

export async function requireStudent() {
  await runClassArchiveMaintenance();
  const session = await getStudentSession();
  if (!session) {
    redirect("/student/login");
  }
  return session;
}

export async function redirectIfAuthenticated() {
  const student = await getStudentSession();
  if (student) {
    redirect("/student/portal");
  }

  const profile = await getCurrentUserProfile();
  if (!profile) {
    return;
  }

  if (profile.role === "admin") {
    redirect("/admin/dashboard");
  }

  redirect("/teacher/classes");
}
