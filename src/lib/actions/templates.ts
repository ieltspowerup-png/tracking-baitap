"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ensureAdminUser } from "@/lib/actions/_helpers";
import { supabaseAdmin } from "@/lib/supabase/admin";

function parseSessionsInput(raw: string): { title: string; homeworkPrompt: string | null }[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [titlePart, promptPart] = line.split("|");
      const title = titlePart?.trim() ?? "";
      const prompt = promptPart?.trim() ?? "";
      return {
        title,
        homeworkPrompt: prompt.length > 0 ? prompt : null,
      };
    })
    .filter((item) => item.title.length > 0);
}

function parseSessionsJson(raw: string): { title: string; homeworkPrompt: string | null }[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .map((item) => {
        if (!item || typeof item !== "object") {
          return null;
        }

        const title = String((item as { title?: unknown }).title ?? "");
        const homeworkPrompt = String((item as { homeworkPrompt?: unknown }).homeworkPrompt ?? "");

        return {
          title: title.trim(),
          homeworkPrompt: homeworkPrompt.length > 0 ? homeworkPrompt : null,
        };
      })
      .filter((item): item is { title: string; homeworkPrompt: string | null } => !!item && item.title.length > 0);
  } catch {
    return [];
  }
}

export async function createTemplateAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const sessionsText = String(formData.get("sessions_text") ?? "").trim();
  const sessionsJson = String(formData.get("sessions_json") ?? "").trim();

  if (!name) {
    redirect("/admin/templates?error=Template%20name%20is%20required");
  }

  const sessions = sessionsJson ? parseSessionsJson(sessionsJson) : parseSessionsInput(sessionsText);
  if (sessions.length === 0) {
    redirect("/admin/templates?error=At%20least%20one%20session%20is%20required");
  }

  const { data: template, error } = await supabaseAdmin
    .from("class_templates")
    .insert({
      name,
      description: description || null,
      is_archived: false,
    })
    .select("id")
    .single();

  if (error || !template) {
    redirect(`/admin/templates?error=${encodeURIComponent(error?.message ?? "Failed%20to%20create%20template")}`);
  }

  const payload = sessions.map((session, index) => ({
    template_id: template.id,
    session_no: index + 1,
    title: session.title,
    homework_prompt: session.homeworkPrompt,
  }));

  const { error: sessionsError } = await supabaseAdmin.from("template_sessions").insert(payload);

  if (sessionsError) {
    redirect(`/admin/templates?error=${encodeURIComponent(sessionsError.message)}`);
  }

  revalidatePath("/admin/templates");
  redirect("/admin/templates?success=Template%20created");
}

export async function updateTemplateAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const templateId = String(formData.get("template_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!templateId || !name) {
    redirect("/admin/templates?error=Missing%20template%20id%20or%20name");
  }

  const { error } = await supabaseAdmin
    .from("class_templates")
    .update({ name, description: description || null })
    .eq("id", templateId);

  if (error) {
    redirect(`/admin/templates?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/admin/templates");
  redirect("/admin/templates?success=Template%20updated");
}

export async function replaceTemplateSessionsAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const templateId = String(formData.get("template_id") ?? "").trim();
  const sessionsText = String(formData.get("sessions_text") ?? "").trim();

  if (!templateId) {
    redirect("/admin/templates?error=Missing%20template%20id");
  }

  const sessions = parseSessionsInput(sessionsText);
  if (sessions.length === 0) {
    redirect("/admin/templates?error=At%20least%20one%20session%20is%20required");
  }

  const { data: classUsage, error: usageError } = await supabaseAdmin
    .from("classes")
    .select("id")
    .eq("template_id", templateId)
    .limit(1);

  if (usageError) {
    redirect(`/admin/templates?error=${encodeURIComponent(usageError.message)}`);
  }

  if ((classUsage ?? []).length > 0) {
    redirect("/admin/templates?error=Cannot%20replace%20sessions%20for%20used%20template");
  }

  const { error: deleteError } = await supabaseAdmin.from("template_sessions").delete().eq("template_id", templateId);
  if (deleteError) {
    redirect(`/admin/templates?error=${encodeURIComponent(deleteError.message)}`);
  }

  const payload = sessions.map((session, index) => ({
    template_id: templateId,
    session_no: index + 1,
    title: session.title,
    homework_prompt: session.homeworkPrompt,
  }));

  const { error: insertError } = await supabaseAdmin.from("template_sessions").insert(payload);
  if (insertError) {
    redirect(`/admin/templates?error=${encodeURIComponent(insertError.message)}`);
  }

  revalidatePath("/admin/templates");
  redirect("/admin/templates?success=Template%20sessions%20updated");
}

export async function deleteOrArchiveTemplateAction(formData: FormData): Promise<void> {
  await ensureAdminUser();

  const templateId = String(formData.get("template_id") ?? "").trim();
  if (!templateId) {
    redirect("/admin/templates?error=Missing%20template%20id");
  }

  const { data, error } = await supabaseAdmin.rpc("delete_or_archive_template", {
    p_template_id: templateId,
  });

  if (error) {
    redirect(`/admin/templates?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/admin/templates");
  const action = String(data ?? "updated");
  redirect(`/admin/templates?success=Template%20${encodeURIComponent(action)}`);
}
