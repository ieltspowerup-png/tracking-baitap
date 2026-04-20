import { CreateClassForm } from "@/components/admin/create-class-form";
import { listActiveTemplates, listStudentsBasic, listTeachers, listTemplateSessions } from "@/lib/data/admin";

export default async function AdminCreateClassPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const params = await searchParams;

  const [templates, teachers, students] = await Promise.all([listActiveTemplates(), listTeachers(), listStudentsBasic()]);

  const templatesWithSessions = await Promise.all(
    templates.map(async (template) => ({
      id: template.id,
      name: template.name,
      sessions: await listTemplateSessions(template.id),
    })),
  );

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-slate-900">Create Class</h2>

      {params.error ? <p className="text-sm text-red-600">{params.error}</p> : null}
      {params.success ? <p className="text-sm text-emerald-700">{params.success}</p> : null}

      <CreateClassForm templates={templatesWithSessions} teachers={teachers} students={students} />
    </div>
  );
}
