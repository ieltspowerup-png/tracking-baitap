"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";

import { ensureAdminUser } from "@/lib/actions/_helpers";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type GeneratedCredential = {
  fullName: string;
  studentCode: string;
  pin: string;
};

export type StudentCreateState = {
  ok: boolean;
  message: string;
  generated: GeneratedCredential[];
};

function okState(message: string, generated: GeneratedCredential[]): StudentCreateState {
  return { ok: true, message, generated };
}

function failState(message: string): StudentCreateState {
  return { ok: false, message, generated: [] };
}

function parseCsvNames(input: string): string[] {
  const raw = input.trim();
  if (!raw) {
    return [];
  }

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const names: string[] = [];

  for (const line of lines) {
    const lowered = line.toLowerCase();
    if (lowered === "full_name" || lowered === "name") {
      continue;
    }

    if (line.includes(",")) {
      const firstCell = line.split(",")[0]?.trim().replace(/^"|"$/g, "");
      if (firstCell) {
        names.push(firstCell);
      }
    } else {
      names.push(line.replace(/^"|"$/g, ""));
    }
  }

  return names;
}

async function createOneStudent(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  fullName: string,
): Promise<GeneratedCredential> {
  const { data, error } = await supabase.rpc("create_student_admin", {
    p_full_name: fullName,
  });

  if (error || !data || data.length === 0) {
    throw new Error(error?.message ?? "Failed to create student");
  }

  const row = data[0] as { student_id: string; student_code: string; pin: string };

  await supabaseAdmin.from("student_pin_snapshots").upsert({
    student_id: row.student_id,
    current_pin: row.pin,
    updated_at: new Date().toISOString(),
  });

  return {
    fullName,
    studentCode: row.student_code,
    pin: row.pin,
  };
}

export async function createStudentAction(
  _prevState: StudentCreateState,
  formData: FormData,
): Promise<StudentCreateState> {
  await ensureAdminUser();
  const supabase = await createSupabaseServerClient();

  const fullName = String(formData.get("full_name") ?? "").trim();
  if (!fullName) {
    return failState("Full name is required.");
  }

  try {
    const created = await createOneStudent(supabase, fullName);
    return okState("Student created successfully.", [created]);
  } catch (error) {
    return failState(error instanceof Error ? error.message : "Unexpected error.");
  }
}

export async function importStudentsCsvAction(
  _prevState: StudentCreateState,
  formData: FormData,
): Promise<StudentCreateState> {
  await ensureAdminUser();
  const supabase = await createSupabaseServerClient();

  const csvText = String(formData.get("csv_text") ?? "");
  const names = parseCsvNames(csvText);

  if (names.length === 0) {
    return failState("No valid names found in CSV input.");
  }

  if (names.length > 100) {
    return failState("Please import at most 100 students per batch.");
  }

  try {
    const generated: GeneratedCredential[] = [];
    for (const name of names) {
      generated.push(await createOneStudent(supabase, name));
    }

    return okState(`Imported ${generated.length} students.`, generated);
  } catch (error) {
    return failState(error instanceof Error ? error.message : "Unexpected error.");
  }
}

export async function createTwentyStudentsAction(
  _prevState: StudentCreateState,
  _formData: FormData,
): Promise<StudentCreateState> {
  void _prevState;
  void _formData;
  await ensureAdminUser();
  const supabase = await createSupabaseServerClient();

  const names = Array.from({ length: 20 }, (_, index) => `Hoc vien ${String(index + 1).padStart(2, "0")}`);

  try {
    const generated: GeneratedCredential[] = [];
    for (const name of names) {
      generated.push(await createOneStudent(supabase, name));
    }

    return okState("Da tao 20 hoc vien mau thanh cong.", generated);
  } catch (error) {
    return failState(error instanceof Error ? error.message : "Unexpected error.");
  }
}

export async function resetStudentPinAction(formData: FormData): Promise<void> {
  await ensureAdminUser();
  const supabase = await createSupabaseServerClient();

  const studentId = String(formData.get("student_id") ?? "").trim();
  const studentCode = String(formData.get("student_code") ?? "").trim();

  if (!studentId) {
    redirect("/admin/students?reset_error=Missing%20student%20id");
  }

  const { data, error } = await supabase.rpc("reset_student_pin_admin", {
    p_student_id: studentId,
  });

  if (error || !data || data.length === 0) {
    const message = encodeURIComponent(error?.message ?? "Failed to reset PIN");
    redirect(`/admin/students?reset_error=${message}`);
  }

  const row = data[0] as { pin: string };
  await supabaseAdmin.from("student_pin_snapshots").upsert({
    student_id: studentId,
    current_pin: row.pin,
    updated_at: new Date().toISOString(),
  });

  redirect(
    `/admin/students?credential_account=${encodeURIComponent(studentCode)}&credential_value=${encodeURIComponent(
      row.pin,
    )}`,
  );
}

export async function setStudentPinAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const studentId = String(formData.get("student_id") ?? "").trim();
  const studentCode = String(formData.get("student_code") ?? "").trim();
  const pin = String(formData.get("pin") ?? "").trim();

  if (!studentId || !pin) {
    redirect("/admin/students?reset_error=Missing%20student%20or%20PIN");
  }

  if (!/^\d{4,10}$/.test(pin)) {
    redirect("/admin/students?reset_error=PIN%20must%20be%204-10%20digits");
  }

  const pinSalt = randomBytes(16).toString("hex");

  const { data: hashData, error: hashError } = await supabaseAdmin.rpc("hash_pin", {
    p_pin: pin,
    p_salt: pinSalt,
  });

  if (hashError) {
    redirect(`/admin/students?reset_error=${encodeURIComponent(hashError.message)}`);
  }

  const { error: updateStudentError } = await supabaseAdmin
    .from("students")
    .update({ pin_salt: pinSalt, pin_hash: String(hashData ?? "") })
    .eq("id", studentId);

  if (updateStudentError) {
    redirect(`/admin/students?reset_error=${encodeURIComponent(updateStudentError.message)}`);
  }

  await supabaseAdmin.from("student_pin_snapshots").upsert({
    student_id: studentId,
    current_pin: pin,
    updated_at: new Date().toISOString(),
  });

  await supabaseAdmin
    .from("student_auth_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("student_id", studentId)
    .is("revoked_at", null);

  redirect(`/admin/students?credential_account=${encodeURIComponent(studentCode)}&credential_value=${encodeURIComponent(pin)}`);
}

export async function bulkAddStudentsToClassAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const classId = String(formData.get("class_id") ?? "").trim();
  const studentIds = formData
    .getAll("student_ids")
    .map((item) => String(item).trim())
    .filter(Boolean);

  if (!classId) {
    redirect("/admin/students?bulk_error=Please%20select%20a%20class");
  }

  if (studentIds.length === 0) {
    redirect("/admin/students?bulk_error=No%20students%20selected");
  }

  const payload = studentIds.map((studentId) => ({
    class_id: classId,
    student_id: studentId,
  }));

  const { error } = await supabaseAdmin.from("class_students").upsert(payload, {
    onConflict: "class_id,student_id",
  });

  if (error) {
    redirect(`/admin/students?bulk_error=${encodeURIComponent(error.message)}`);
  }

  redirect(`/admin/students?bulk_success=${encodeURIComponent(`Added ${studentIds.length} students`)}`);
}

export async function bulkRemoveStudentsFromClassAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const classId = String(formData.get("class_id") ?? "").trim();
  const studentIds = formData
    .getAll("student_ids")
    .map((item) => String(item).trim())
    .filter(Boolean);

  if (!classId) {
    redirect("/admin/students?bulk_error=Please%20select%20a%20class");
  }

  if (studentIds.length === 0) {
    redirect("/admin/students?bulk_error=No%20students%20selected");
  }

  const { data: sessions, error: sessionsError } = await supabaseAdmin
    .from("class_sessions")
    .select("id")
    .eq("class_id", classId);

  if (sessionsError) {
    redirect(`/admin/students?bulk_error=${encodeURIComponent(sessionsError.message)}`);
  }

  const sessionIds = (sessions ?? []).map((row) => row.id);
  if (sessionIds.length > 0) {
    const { error: deleteSubmissionsError } = await supabaseAdmin
      .from("submissions")
      .delete()
      .in("student_id", studentIds)
      .in("class_session_id", sessionIds);

    if (deleteSubmissionsError) {
      redirect(`/admin/students?bulk_error=${encodeURIComponent(deleteSubmissionsError.message)}`);
    }
  }

  const { error: deleteClassStudentsError } = await supabaseAdmin
    .from("class_students")
    .delete()
    .eq("class_id", classId)
    .in("student_id", studentIds);

  if (deleteClassStudentsError) {
    redirect(`/admin/students?bulk_error=${encodeURIComponent(deleteClassStudentsError.message)}`);
  }

  redirect(`/admin/students?bulk_success=${encodeURIComponent(`Removed ${studentIds.length} students`)}`);
}

export async function deleteStudentAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const studentId = String(formData.get("student_id") ?? "").trim();
  const account = String(formData.get("student_code") ?? "").trim();

  if (!studentId) {
    redirect("/admin/students?error=Missing%20student%20id");
  }

  const { error } = await supabaseAdmin.from("students").delete().eq("id", studentId);
  if (error) {
    redirect(`/admin/students?error=${encodeURIComponent(error.message)}`);
  }

  redirect(
    `/admin/students?success=${encodeURIComponent("Student deleted.")}${
      account ? `&credential_account=${encodeURIComponent(account)}&credential_value=${encodeURIComponent("deleted")}` : ""
    }`,
  );
}

export async function bulkDeleteStudentsAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const studentIds = formData
    .getAll("student_ids")
    .map((item) => String(item).trim())
    .filter(Boolean);

  if (studentIds.length === 0) {
    redirect("/admin/students?bulk_error=No%20students%20selected");
  }

  const { error } = await supabaseAdmin.from("students").delete().in("id", studentIds);
  if (error) {
    redirect(`/admin/students?bulk_error=${encodeURIComponent(error.message)}`);
  }

  redirect(`/admin/students?bulk_success=${encodeURIComponent(`Deleted ${studentIds.length} students`)}`);
}
