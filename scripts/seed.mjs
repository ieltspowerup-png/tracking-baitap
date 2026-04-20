import crypto from "node:crypto";
import process from "node:process";

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function hashPin(pin, salt) {
  return crypto.createHash("sha256").update(pin + salt).digest("hex");
}

async function ensureUser({ email, password, fullName, role }) {
  const listed = await supabase.auth.admin.listUsers();
  if (listed.error) throw listed.error;

  let user = listed.data.users.find((u) => u.email === email);
  if (!user) {
    const created = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (created.error || !created.data.user) throw created.error ?? new Error(`Cannot create user ${email}`);
    user = created.data.user;
  }

  const { error: profileError } = await supabase.from("profiles").upsert({
    id: user.id,
    full_name: fullName,
    role,
  });

  if (profileError) throw profileError;
  return user;
}

async function seed() {
  console.log("Seeding Homework Tracker demo data...");

  const adminUser = await ensureUser({
    email: "admin@demo.local",
    password: "Demo123!",
    fullName: "System Admin",
    role: "admin",
  });

  const teacherUser = await ensureUser({
    email: "teacher@demo.local",
    password: "Demo123!",
    fullName: "Teacher One",
    role: "teacher",
  });

  const { data: template, error: templateError } = await supabase
    .from("class_templates")
    .upsert(
      {
        name: "React Basic 8 Sessions",
        description: "Template cho lop React can ban",
        is_archived: false,
      },
      { onConflict: "name" },
    )
    .select("id")
    .single();

  if (templateError || !template) throw templateError ?? new Error("Cannot create template");

  await supabase.from("template_sessions").delete().eq("template_id", template.id);

  const sessions = [
    "Intro + Setup",
    "Components",
    "Props + State",
    "Event + Form",
    "Fetch API",
    "Routing",
    "Mini Project",
    "Review",
  ];

  const { error: templateSessionError } = await supabase.from("template_sessions").insert(
    sessions.map((title, i) => ({
      template_id: template.id,
      session_no: i + 1,
      title,
      homework_prompt: `Homework for ${title}`,
    })),
  );

  if (templateSessionError) throw templateSessionError;

  const studentSeed = [
    { code: "STU001", name: "Nguyen Van A", pin: "1111" },
    { code: "STU002", name: "Tran Thi B", pin: "2222" },
    { code: "STU003", name: "Le Van C", pin: "3333" },
    { code: "STU004", name: "Pham Thi D", pin: "4444" },
    { code: "STU005", name: "Hoang Van E", pin: "5555" },
  ];

  for (const s of studentSeed) {
    const salt = crypto.randomBytes(8).toString("hex");
    const pinHash = hashPin(s.pin, salt);

    const { error: studentErr } = await supabase.from("students").upsert(
      {
        student_code: s.code,
        full_name: s.name,
        pin_salt: salt,
        pin_hash: pinHash,
        is_active: true,
      },
      { onConflict: "student_code" },
    );

    if (studentErr) throw studentErr;
  }

  const { data: students, error: loadStudentsErr } = await supabase
    .from("students")
    .select("id, student_code")
    .in(
      "student_code",
      studentSeed.map((s) => s.code),
    );

  if (loadStudentsErr || !students) throw loadStudentsErr ?? new Error("Cannot load students");

  const existingClass = await supabase.from("classes").select("id").eq("class_name", "React K18 Demo").maybeSingle();
  if (existingClass.error) throw existingClass.error;
  if (existingClass.data?.id) {
    const { error: deleteOldClassErr } = await supabase.from("classes").delete().eq("id", existingClass.data.id);
    if (deleteOldClassErr) throw deleteOldClassErr;
  }

  const { data: newClassId, error: createClassErr } = await supabase.rpc("create_class_with_sessions", {
    p_class_name: "React K18 Demo",
    p_template_id: template.id,
    p_teacher_id: teacherUser.id,
    p_start_date: "2026-04-20",
    p_schedule_type: "357",
    p_deadline_rule_type: "days_after",
    p_deadline_days_after: 2,
    p_deadline_fixed_time: null,
    p_created_by: adminUser.id,
    p_student_ids: students.map((s) => s.id),
  });

  if (createClassErr || !newClassId) throw createClassErr ?? new Error("Cannot create class from template");

  console.log("Seed completed.");
  console.log("Admin login   : admin@demo.local / Demo123!");
  console.log("Teacher login : teacher@demo.local / Demo123!");
  console.log("Student logins:");
  for (const s of studentSeed) {
    console.log(`- ${s.code} / ${s.pin}`);
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
