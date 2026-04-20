import {
  createTeacherAction,
  deleteTeacherAction,
  resetTeacherPasswordAction,
} from "@/lib/actions/teachers";
import { listTeachersForAdmin } from "@/lib/data/admin";

import { ConfirmSubmitButton } from "@/components/common/confirm-submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default async function AdminTeachersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const params = await searchParams;
  const teachers = await listTeachersForAdmin();

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-slate-900">Teacher Management</h2>

      {params.error ? <p className="text-sm text-red-600">{params.error}</p> : null}
      {params.success ? <p className="text-sm text-emerald-700">{params.success}</p> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Teacher</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createTeacherAction} className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="full_name">Full name</Label>
              <Input id="full_name" name="full_name" required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="password">Initial password</Label>
              <Input id="password" name="password" type="password" minLength={8} required />
            </div>
            <div className="md:col-span-3">
              <Button type="submit">Create teacher</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Teachers</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b text-left text-slate-600">
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Classes</th>
                  <th className="py-2 pr-3">Reset Password</th>
                  <th className="py-2">Delete</th>
                </tr>
              </thead>
              <tbody>
                {teachers.map((teacher) => (
                  <tr key={teacher.id} className="border-b align-top">
                    <td className="py-3 pr-3">{teacher.full_name}</td>
                    <td className="py-3 pr-3">{teacher.email || "-"}</td>
                    <td className="py-3 pr-3">{teacher.class_count}</td>
                    <td className="py-3 pr-3">
                      <form action={resetTeacherPasswordAction} className="flex items-center gap-2">
                        <input type="hidden" name="teacher_id" value={teacher.id} />
                        <Input name="new_password" type="password" minLength={8} required placeholder="New password" />
                        <Button size="sm" type="submit" variant="outline">
                          Reset
                        </Button>
                      </form>
                    </td>
                    <td className="py-3">
                      <form action={deleteTeacherAction}>
                        <input type="hidden" name="teacher_id" value={teacher.id} />
                        <ConfirmSubmitButton
                          size="sm"
                          type="submit"
                          variant="destructive"
                          confirmMessage="Delete this teacher account?"
                        >
                          Delete
                        </ConfirmSubmitButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
