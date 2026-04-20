import { MembersTable } from "@/components/admin/members-table";
import { StudentAdminPanel } from "@/components/admin/student-admin-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { listClassesBasic, listMembersForAdmin } from "@/lib/data/admin";

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    reset_error?: string;
    bulk_error?: string;
    bulk_success?: string;
    credential_account?: string;
    credential_value?: string;
    success?: string;
    error?: string;
  }>;
}) {
  const params = await searchParams;

  const [members, classes] = await Promise.all([listMembersForAdmin(), listClassesBasic()]);

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-slate-900">Members</h2>

      <StudentAdminPanel />

      {params.reset_error ? <p className="text-sm text-red-600">{params.reset_error}</p> : null}
      {params.bulk_error ? <p className="text-sm text-red-600">{params.bulk_error}</p> : null}
      {params.bulk_success ? <p className="text-sm text-emerald-700">{params.bulk_success}</p> : null}
      {params.error ? <p className="text-sm text-red-600">{params.error}</p> : null}
      {params.success ? <p className="text-sm text-emerald-700">{params.success}</p> : null}
      {params.credential_account && params.credential_value ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Credential updated - {params.credential_account}: <strong>{params.credential_value}</strong>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Export Student Credentials By Class</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-slate-600">
            This CSV will rotate PIN for all students in the selected class, then download full credentials including new PIN.
          </p>
          <form action="/api/admin/class-credentials" method="get" className="flex flex-wrap items-end gap-2">
            <div className="min-w-[260px] space-y-1">
              <Label htmlFor="class_id">Class</Label>
              <Select id="class_id" name="class_id" required defaultValue="">
                <option value="" disabled>
                  Select class
                </option>
                {classes.map((classItem) => (
                  <option key={classItem.id} value={classItem.id}>
                    {classItem.class_name}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit">Reset PIN + Export CSV</Button>
          </form>
        </CardContent>
      </Card>

      <MembersTable members={members} classes={classes} />
    </div>
  );
}
