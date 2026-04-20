"use server";

import { redirect } from "next/navigation";

import { runClassArchiveMaintenance } from "@/lib/data/maintenance";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function ensureAdminUser() {
  await runClassArchiveMaintenance();
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile, error } = await supabaseAdmin
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .single();

  if (error || !profile || profile.role !== "admin") {
    redirect("/login");
  }

  return profile;
}

export async function ensureTeacherUser() {
  await runClassArchiveMaintenance();
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile, error } = await supabaseAdmin
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .single();

  if (error || !profile || profile.role !== "teacher") {
    redirect("/login");
  }

  return profile;
}
