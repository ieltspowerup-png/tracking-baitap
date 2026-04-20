import { supabaseAdmin } from "@/lib/supabase/admin";

async function getAuthUserEmailMap() {
  const usersById = new Map<string, string>();
  let page = 1;

  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 500 });
    if (error) {
      throw new Error(error.message);
    }

    const users = data.users ?? [];
    for (const user of users) {
      usersById.set(user.id, user.email ?? "");
    }

    if (users.length < 500) {
      break;
    }

    page += 1;
  }

  return usersById;
}

export async function listTemplatesWithSessions() {
  const { data, error } = await supabaseAdmin
    .from("class_templates")
    .select("id, name, description, is_archived, created_at, template_sessions(id, session_no, title, homework_prompt)")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}

export async function listActiveTemplates() {
  const { data, error } = await supabaseAdmin
    .from("class_templates")
    .select("id, name")
    .eq("is_archived", false)
    .order("name", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}

export async function listTemplateSessions(templateId: string) {
  const { data, error } = await supabaseAdmin
    .from("template_sessions")
    .select("id, session_no, title, homework_prompt")
    .eq("template_id", templateId)
    .order("session_no", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}

export async function listTeachers() {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name")
    .eq("role", "teacher")
    .order("full_name", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}

export type AdminTeacherRow = {
  id: string;
  full_name: string;
  email: string;
  class_count: number;
  created_at: string;
};

export async function listTeachersForAdmin(): Promise<AdminTeacherRow[]> {
  const { data: teacherProfiles, error: teacherError } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, created_at")
    .eq("role", "teacher")
    .order("created_at", { ascending: false });

  if (teacherError) {
    throw new Error(teacherError.message);
  }

  const { data: classesData, error: classesError } = await supabaseAdmin.from("classes").select("teacher_id");
  if (classesError) {
    throw new Error(classesError.message);
  }

  const classCountMap = new Map<string, number>();
  for (const row of classesData ?? []) {
    const teacherId = row.teacher_id;
    classCountMap.set(teacherId, (classCountMap.get(teacherId) ?? 0) + 1);
  }

  const usersById = await getAuthUserEmailMap();

  return (teacherProfiles ?? []).map((row) => ({
    id: row.id,
    full_name: row.full_name,
    email: usersById.get(row.id) ?? "",
    class_count: classCountMap.get(row.id) ?? 0,
    created_at: row.created_at,
  }));
}

export type AdminMemberRow = {
  id: string;
  role: "student" | "teacher";
  full_name: string;
  account: string;
  credential: string | null;
  is_active: boolean;
  created_at: string;
  class_names: string[];
  class_ids: string[];
};

export async function listMembersForAdmin(): Promise<AdminMemberRow[]> {
  const [students, teacherProfilesResult, classesResult, usersById] = await Promise.all([
    listStudentsWithClasses(),
    supabaseAdmin
      .from("profiles")
      .select("id, full_name, created_at")
      .eq("role", "teacher")
      .order("created_at", { ascending: false }),
    supabaseAdmin.from("classes").select("id, class_name, teacher_id"),
    getAuthUserEmailMap(),
  ]);

  if (teacherProfilesResult.error) {
    throw new Error(teacherProfilesResult.error.message);
  }

  if (classesResult.error) {
    throw new Error(classesResult.error.message);
  }

  const teacherPasswordMap = new Map<string, string>();
  const { data: teacherPasswords, error: teacherPasswordsError } = await supabaseAdmin
    .from("teacher_password_snapshots")
    .select("teacher_id, latest_password");

  if (!teacherPasswordsError) {
    for (const row of teacherPasswords ?? []) {
      teacherPasswordMap.set(row.teacher_id, row.latest_password);
    }
  }

  const studentRows: AdminMemberRow[] = students.map((student) => ({
    id: student.id,
    role: "student",
    full_name: student.full_name,
    account: student.student_code,
    credential: student.student_pin_snapshots?.[0]?.current_pin ?? null,
    is_active: student.is_active,
    created_at: student.created_at,
    class_names: student.class_students
      .map((entry) => entry.classes?.[0]?.class_name)
      .filter((name): name is string => Boolean(name)),
    class_ids: student.class_students.map((entry) => entry.class_id),
  }));

  const teacherClasses = classesResult.data ?? [];
  const teacherRows: AdminMemberRow[] = (teacherProfilesResult.data ?? []).map((teacher) => {
    const matchedClasses = teacherClasses.filter((item) => item.teacher_id === teacher.id);
    return {
      id: teacher.id,
      role: "teacher",
      full_name: teacher.full_name,
      account: usersById.get(teacher.id) ?? "",
      credential: teacherPasswordMap.get(teacher.id) ?? null,
      is_active: true,
      created_at: teacher.created_at,
      class_names: matchedClasses.map((item) => item.class_name),
      class_ids: matchedClasses.map((item) => item.id),
    };
  });

  return [...studentRows, ...teacherRows].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

export async function listClassesBasic() {
  const { data, error } = await supabaseAdmin
    .from("classes")
    .select("id, class_name")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}

export async function listClassesWithTeacher() {
  const { data, error } = await supabaseAdmin
    .from("classes")
    .select("id, class_name, start_date, created_at, is_archived, lifecycle_status, profiles!classes_teacher_id_fkey(full_name)")
    .order("created_at", { ascending: false });

  if (error) {
    // Backward-compatible fallback when Phase 6 migration has not been applied yet.
    if (error.message.includes("classes.is_archived") || error.message.includes("classes.lifecycle_status")) {
      const { data: fallbackData, error: fallbackError } = await supabaseAdmin
        .from("classes")
        .select("id, class_name, start_date, created_at, profiles!classes_teacher_id_fkey(full_name)")
        .order("created_at", { ascending: false });

      if (fallbackError) {
        throw new Error(fallbackError.message);
      }

      return (fallbackData ?? []).map((item) => ({
        id: item.id,
        class_name: item.class_name,
        start_date: item.start_date,
        created_at: item.created_at,
        is_archived: false,
        lifecycle_status: "active",
        teacher_name: (Array.isArray(item.profiles) ? item.profiles[0] : item.profiles)?.full_name ?? "-",
      }));
    }

    throw new Error(error.message);
  }

  return (data ?? []).map((item) => ({
    id: item.id,
    class_name: item.class_name,
    start_date: item.start_date,
    created_at: item.created_at,
    is_archived: Boolean(item.is_archived),
    lifecycle_status: item.lifecycle_status ?? (item.is_archived ? "archived" : "active"),
    teacher_name: (Array.isArray(item.profiles) ? item.profiles[0] : item.profiles)?.full_name ?? "-",
  }));
}

export async function listStudentsBasic() {
  const { data, error } = await supabaseAdmin
    .from("students")
    .select("id, full_name, student_code, is_active, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}

export async function listStudentsWithClasses() {
  const { data, error } = await supabaseAdmin
    .from("students")
    .select(
      "id, full_name, student_code, is_active, created_at, class_students(class_id, classes(id, class_name)), student_pin_snapshots(current_pin, updated_at)",
    )
    .order("created_at", { ascending: false });

  if (error) {
    // Backward-compatible fallback when PostgREST schema cache has not picked up
    // students -> student_pin_snapshots relationship yet.
    if (error.message.includes("student_pin_snapshots")) {
      const { data: studentsData, error: studentsError } = await supabaseAdmin
        .from("students")
        .select("id, full_name, student_code, is_active, created_at, class_students(class_id, classes(id, class_name))")
        .order("created_at", { ascending: false });

      if (studentsError) {
        throw new Error(studentsError.message);
      }

      const { data: pinData, error: pinError } = await supabaseAdmin
        .from("student_pin_snapshots")
        .select("student_id, current_pin, updated_at");

      // If snapshots table is missing/not migrated yet, we still return student rows.
      if (pinError) {
        return (studentsData ?? []).map((item) => ({
          ...item,
          student_pin_snapshots: [],
        }));
      }

      const pinMap = new Map<string, { current_pin: string; updated_at: string }>();
      for (const row of pinData ?? []) {
        pinMap.set(row.student_id, {
          current_pin: row.current_pin,
          updated_at: row.updated_at,
        });
      }

      return (studentsData ?? []).map((item) => ({
        ...item,
        student_pin_snapshots: pinMap.has(item.id) ? [pinMap.get(item.id)!] : [],
      }));
    }

    throw new Error(error.message);
  }

  return data ?? [];
}
