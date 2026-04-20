import {
  deleteOrArchiveTemplateAction,
  replaceTemplateSessionsAction,
  updateTemplateAction,
} from "@/lib/actions/templates";
import { listTemplatesWithSessions } from "@/lib/data/admin";

import { TemplateCreateForm } from "@/components/admin/template-create-form";
import { ConfirmSubmitButton } from "@/components/common/confirm-submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

function sessionsToText(
  sessions: { session_no: number; title: string; homework_prompt: string | null }[] | null,
): string {
  return (sessions ?? [])
    .slice()
    .sort((a, b) => a.session_no - b.session_no)
    .map((session) => `${session.title}${session.homework_prompt ? ` | ${session.homework_prompt}` : ""}`)
    .join("\n");
}

export default async function AdminTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const params = await searchParams;
  const templates = await listTemplatesWithSessions();

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-slate-900">Class Templates</h2>

      {params.error ? <p className="text-sm text-red-600">{params.error}</p> : null}
      {params.success ? <p className="text-sm text-emerald-700">{params.success}</p> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Create Template</CardTitle>
        </CardHeader>
        <CardContent>
          <TemplateCreateForm />
        </CardContent>
      </Card>

      <div className="space-y-4">
        {templates.map((template) => (
          <Card key={template.id}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                <span>{template.name}</span>
                <span className="text-xs text-slate-500">{template.is_archived ? "archived" : "active"}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <form action={updateTemplateAction} className="grid gap-3 md:grid-cols-2">
                <input type="hidden" name="template_id" value={template.id} />
                <div className="space-y-1">
                  <Label>Name</Label>
                  <Input name="name" defaultValue={template.name} required />
                </div>
                <div className="space-y-1">
                  <Label>Description</Label>
                  <Input name="description" defaultValue={template.description ?? ""} />
                </div>
                <div className="md:col-span-2">
                  <Button size="sm" type="submit" variant="outline">
                    Update info
                  </Button>
                </div>
              </form>

              <form action={replaceTemplateSessionsAction} className="space-y-1">
                <input type="hidden" name="template_id" value={template.id} />
                <Label>Sessions (editable if template not used)</Label>
                <Textarea
                  name="sessions_text"
                  defaultValue={sessionsToText(template.template_sessions ?? null)}
                  rows={6}
                />
                <Button size="sm" type="submit" variant="outline">
                  Replace sessions
                </Button>
              </form>

              <form action={deleteOrArchiveTemplateAction}>
                <input type="hidden" name="template_id" value={template.id} />
                <ConfirmSubmitButton
                  size="sm"
                  type="submit"
                  variant="destructive"
                  confirmMessage="Delete unused template or archive used template?"
                >
                  Delete (unused) / Archive (used)
                </ConfirmSubmitButton>
              </form>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
