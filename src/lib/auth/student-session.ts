import { createHmac, randomBytes } from "node:crypto";

import { cookies, headers } from "next/headers";

import { serverEnv } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/admin";

const COOKIE_NAME = "ht_student_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;

type StudentSession = {
  sessionId: string;
  studentId: string;
  classId: string;
  expiresAt: string;
};

function hashToken(token: string): string {
  return createHmac("sha256", serverEnv.studentSessionSecret).update(token).digest("hex");
}

function buildCookieToken(): string {
  return randomBytes(48).toString("base64url");
}

export async function setStudentSession(studentId: string, classId: string) {
  const rawToken = buildCookieToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

  const reqHeaders = await headers();
  const userAgent = reqHeaders.get("user-agent");
  const ipAddress = reqHeaders.get("x-forwarded-for") ?? reqHeaders.get("x-real-ip");

  const { error } = await supabaseAdmin.from("student_auth_sessions").insert({
    student_id: studentId,
    class_id: classId,
    token_hash: tokenHash,
    user_agent: userAgent,
    ip_address: ipAddress,
    expires_at: expiresAt,
  });

  if (error) {
    throw new Error(error.message);
  }

  const store = await cookies();
  store.set(COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function getStudentSession(): Promise<StudentSession | null> {
  const store = await cookies();
  const rawToken = store.get(COOKIE_NAME)?.value;
  if (!rawToken) {
    return null;
  }

  const tokenHash = hashToken(rawToken);
  const nowIso = new Date().toISOString();

  const { data, error } = await supabaseAdmin
    .from("student_auth_sessions")
    .select("id, student_id, class_id, expires_at, classes(is_archived)")
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .gt("expires_at", nowIso)
    .single();

  if (error || !data) {
    // Backward-compatible fallback if embedded relation is unavailable.
    if (error?.message?.includes("classes")) {
      const { data: fallbackData, error: fallbackError } = await supabaseAdmin
        .from("student_auth_sessions")
        .select("id, student_id, class_id, expires_at")
        .eq("token_hash", tokenHash)
        .is("revoked_at", null)
        .gt("expires_at", nowIso)
        .single();

      if (fallbackError || !fallbackData) {
        store.delete(COOKIE_NAME);
        return null;
      }

      const { data: classRow, error: classError } = await supabaseAdmin
        .from("classes")
        .select("id, is_archived")
        .eq("id", fallbackData.class_id)
        .single();

      if (classError || !classRow || classRow.is_archived) {
        await supabaseAdmin
          .from("student_auth_sessions")
          .update({ revoked_at: nowIso })
          .eq("id", fallbackData.id)
          .is("revoked_at", null);
        store.delete(COOKIE_NAME);
        return null;
      }

      await supabaseAdmin.from("student_auth_sessions").update({ last_seen_at: nowIso }).eq("id", fallbackData.id);

      return {
        sessionId: fallbackData.id,
        studentId: fallbackData.student_id,
        classId: fallbackData.class_id,
        expiresAt: fallbackData.expires_at,
      };
    }

    store.delete(COOKIE_NAME);
    return null;
  }

  const classInfo = Array.isArray(data.classes) ? data.classes[0] : data.classes;
  if (!classInfo || classInfo.is_archived) {
    await supabaseAdmin
      .from("student_auth_sessions")
      .update({ revoked_at: nowIso })
      .eq("id", data.id)
      .is("revoked_at", null);
    store.delete(COOKIE_NAME);
    return null;
  }

  await supabaseAdmin.from("student_auth_sessions").update({ last_seen_at: nowIso }).eq("id", data.id);

  return {
    sessionId: data.id,
    studentId: data.student_id,
    classId: data.class_id,
    expiresAt: data.expires_at,
  };
}

export async function clearStudentSession() {
  const store = await cookies();
  const rawToken = store.get(COOKIE_NAME)?.value;

  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    await supabaseAdmin
      .from("student_auth_sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("token_hash", tokenHash)
      .is("revoked_at", null);
  }

  store.delete(COOKIE_NAME);
}
