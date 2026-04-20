import Link from "next/link";

import { listClassesWithTeacher } from "@/lib/data/admin";
import { getAdminClassOverview } from "@/lib/data/progress";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function rateBar(value: number, color: string) {
  return (
    <div className="h-2 w-full rounded-full bg-slate-200">
      <div className={`h-2 rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export default async function AdminDashboardPage() {
  const [overview, classes] = await Promise.all([getAdminClassOverview(), listClassesWithTeacher()]);
  const teacherByClassId = new Map(classes.map((item) => [item.id, item.teacher_name]));

  const totals = overview.reduce(
    (acc, row) => {
      acc.students += Number(row.total_students ?? 0);
      acc.expected += Number(row.total_expected_submissions ?? 0);
      acc.pending += Number(row.pending_count ?? 0);
      acc.reviewed += Number(row.reviewed_count ?? 0);
      return acc;
    },
    { students: 0, expected: 0, pending: 0, reviewed: 0 },
  );

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-semibold text-[#0F2343]">Dashboard</h2>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card><CardContent className="pt-6"><p className="text-sm text-slate-500">Total Students</p><p className="text-2xl font-semibold text-[#0F2343]">{totals.students}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-slate-500">Total Submissions</p><p className="text-2xl font-semibold text-[#0F2343]">{totals.expected}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-slate-500">Pending</p><p className="text-2xl font-semibold text-orange-600">{totals.pending}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-slate-500">Reviewed</p><p className="text-2xl font-semibold text-emerald-600">{totals.reviewed}</p></CardContent></Card>
      </div>

      {overview.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-sm text-slate-500">No classes yet.</CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {overview.map((row) => (
            <Card key={row.class_id}>
              <CardHeader>
                <CardTitle className="text-base">{row.class_name}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-slate-700">
                <p>Students: {row.total_students}</p>
                <p>Teacher: {teacherByClassId.get(row.class_id) ?? "-"}</p>
                <p>Pending: {row.pending_count}</p>
                <div>
                  <p className="mb-1 text-xs text-slate-500">Submission rate ({row.submission_rate}%)</p>
                  {rateBar(Number(row.submission_rate ?? 0), "bg-blue-500")}
                </div>
                <div>
                  <p className="mb-1 text-xs text-slate-500">Review rate ({row.review_rate}%)</p>
                  {rateBar(Number(row.review_rate ?? 0), "bg-emerald-500")}
                </div>
                <Link href={`/admin/classes/${row.class_id}`}>
                  <Button size="sm" variant="outline" className="mt-1">View class detail</Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
