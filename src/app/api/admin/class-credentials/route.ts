import { createHash, randomBytes, randomInt } from "node:crypto";

import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

function generatePin(length = 6): string {
  return Array.from({ length }, () => String(randomInt(0, 10))).join("");
}

function generateSalt(): string {
  return randomBytes(16).toString("hex");
}

function hashPin(pin: string, salt: string): string {
  return createHash("sha256").update(pin + salt).digest("hex");
}

function csvEscape(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "admin") {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { searchParams } = new URL(request.url);
  const classId = (searchParams.get("class_id") ?? "").trim();
  if (!classId) {
    return NextResponse.redirect(new URL("/admin/students?bulk_error=Missing%20class", request.url));
  }

  const { data: classData, error: classError } = await supabaseAdmin
    .from("classes")
    .select("id, class_name")
    .eq("id", classId)
    .single();

  if (classError || !classData) {
    return NextResponse.redirect(new URL("/admin/students?bulk_error=Class%20not%20found", request.url));
  }

  const { data: enrolled, error: enrolledError } = await supabaseAdmin
    .from("class_students")
    .select("student_id, students!inner(id, full_name, student_code, is_active)")
    .eq("class_id", classId);

  if (enrolledError) {
    return NextResponse.redirect(
      new URL(`/admin/students?bulk_error=${encodeURIComponent(enrolledError.message)}`, request.url),
    );
  }

  const rows =
    enrolled?.map((entry) => {
      const student = Array.isArray(entry.students) ? entry.students[0] : entry.students;
      return student;
    }) ?? [];

  if (rows.length === 0) {
    return NextResponse.redirect(new URL("/admin/students?bulk_error=No%20students%20in%20this%20class", request.url));
  }

  const exported: Array<{ fullName: string; studentCode: string; pin: string }> = [];

  for (const student of rows) {
    if (!student) {
      continue;
    }

    const pin = generatePin(6);
    const salt = generateSalt();
    const pinHash = hashPin(pin, salt);

    const { error: updateStudentError } = await supabaseAdmin
      .from("students")
      .update({ pin_salt: salt, pin_hash: pinHash })
      .eq("id", student.id);

    if (updateStudentError) {
      return NextResponse.redirect(
        new URL(`/admin/students?bulk_error=${encodeURIComponent(updateStudentError.message)}`, request.url),
      );
    }

    await supabaseAdmin.from("student_pin_snapshots").upsert({
      student_id: student.id,
      current_pin: pin,
      updated_at: new Date().toISOString(),
    });

    const { error: revokeError } = await supabaseAdmin
      .from("student_auth_sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("student_id", student.id)
      .is("revoked_at", null);

    if (revokeError) {
      return NextResponse.redirect(
        new URL(`/admin/students?bulk_error=${encodeURIComponent(revokeError.message)}`, request.url),
      );
    }

    exported.push({
      fullName: student.full_name,
      studentCode: student.student_code,
      pin,
    });
  }

  const headers = ["full_name", "student_code", "pin", "class_name"];
  const lines = exported.map((row) =>
    [row.fullName, row.studentCode, row.pin, classData.class_name].map((value) => csvEscape(value)).join(","),
  );

  const csv = [headers.join(","), ...lines].join("\n");
  const fileName = `class-${classData.class_name.replaceAll(/\s+/g, "-").toLowerCase()}-credentials.csv`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
