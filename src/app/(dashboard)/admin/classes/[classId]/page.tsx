import Link from "next/link";
import { notFound } from "next/navigation";

import { updateClassSessionDateAction } from "@/lib/actions/classes";
import {
  getAdminClassOverview,
  getAdminClassSessionDates,
  getAdminSessionProgress,
  getAdminStudentsProgress,
} from "@/lib/data/progress";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const tabs = [
  { key: "overview", label: "Overview" },
  { key: "students", label: "By Students" },
  { key: "sessions", label: "By Sessions" },
] as const;

type TabKey = (typeof tabs)[number]["key"];

export default async function AdminClassDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ tab?: string; error?: string; success?: string }>;
}) {
  const { classId } = await params;
  const query = await searchParams;
  const tab = ((query.tab as TabKey) || "overview") as TabKey;

  const overviewRows = await getAdminClassOverview();
  const classOverview = overviewRows.find((row) => row.class_id === classId);
  if (!classOverview) {
    notFound();
  }

  const studentsProgress = tab === "students" ? await getAdminStudentsProgress(classId) : [];
  const sessionsProgress = tab === "sessions" ? await getAdminSessionProgress(classId) : [];
  const sessionsDates = tab === "sessions" ? await getAdminClassSessionDates(classId) : [];
  const dateBySessionId = new Map((sessionsDates ?? []).map((item) => [item.id, item]));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-slate-900">{classOverview.class_name}</h2>
        <Link href="/admin/dashboard" className="text-sm text-slate-600 underline">
          Back to dashboard
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={`/admin/classes/${classId}?tab=${item.key}`}
            className={`rounded-md px-3 py-2 text-sm ${tab === item.key ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-700"}`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {query.error ? <p className="text-sm text-red-600">{query.error}</p> : null}
      {query.success ? <p className="text-sm text-emerald-700">{query.success}</p> : null}

      {tab === "overview" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Class Overview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-slate-700">
            <p>Students: {classOverview.total_students}</p>
            <p>Expected submissions: {classOverview.total_expected_submissions}</p>
            <p>Submitted: {classOverview.submitted_count}</p>
            <p>Pending: {classOverview.pending_count}</p>
            <p>Reviewed: {classOverview.reviewed_count}</p>
            <p>Unreviewed: {classOverview.unreviewed_count}</p>
            <p>Submission rate: {classOverview.submission_rate}%</p>
            <p>Review rate: {classOverview.review_rate}%</p>
          </CardContent>
        </Card>
      ) : null}

      {tab === "students" ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Students Progress</CardTitle>
            <a
              href={`/api/admin/classes/${classId}/students-progress-excel`}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Download Excel
            </a>
          </CardHeader>
          <CardContent>
            <div className="overflow-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-600">
                    <th className="py-2">Name</th>
                    <th className="py-2">Code</th>
                    <th className="py-2">Pending</th>
                    <th className="py-2">Late</th>
                    <th className="py-2">Submitted</th>
                    <th className="py-2">Reviewed</th>
                    <th className="py-2">Completion</th>
                  </tr>
                </thead>
                <tbody>
                  {studentsProgress.map((row) => {
                    const total = row.pending + row.late + row.submitted + row.reviewed;
                    const completed = row.submitted + row.reviewed;
                    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

                    return (
                      <tr key={row.studentId} className="border-b border-slate-100">
                        <td className="py-2">{row.fullName}</td>
                        <td className="py-2 font-mono">{row.studentCode}</td>
                        <td className="py-2">{row.pending}</td>
                        <td className="py-2">{row.late}</td>
                        <td className="py-2">{row.submitted}</td>
                        <td className="py-2">{row.reviewed}</td>
                        <td className="py-2">
                          <div className="w-48 space-y-1">
                            <div className="text-xs text-slate-600">{percent}%</div>
                            <div className="h-2 rounded-full bg-slate-200">
                              <div className="h-2 rounded-full bg-[#FF4600]" style={{ width: `${percent}%` }} />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {studentsProgress.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        No students in this class yet.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {tab === "sessions" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sessions Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-auto">
              <table className="w-full min-w-[1100px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-600">
                    <th className="py-2">Session</th>
                    <th className="py-2">Class date</th>
                    <th className="py-2">Deadline</th>
                    <th className="py-2">Expected</th>
                    <th className="py-2">Pending</th>
                    <th className="py-2">Submitted</th>
                    <th className="py-2">Reviewed</th>
                    <th className="py-2">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {sessionsProgress.map((row) => (
                    <tr key={row.class_session_id} className="border-b border-slate-100">
                      <td className="py-2">#{row.session_no} - {row.title}</td>
                      <td className="py-2">
                        <form action={updateClassSessionDateAction} className="flex items-center gap-2">
                          <input type="hidden" name="class_id" value={classId} />
                          <input type="hidden" name="class_session_id" value={row.class_session_id} />
                          <input
                            name="class_date"
                            type="date"
                            defaultValue={dateBySessionId.get(row.class_session_id)?.class_date ?? ""}
                            className="rounded-md border border-slate-300 px-2 py-1 text-xs"
                            required
                          />
                          <Button size="sm" variant="outline" type="submit">
                            Save
                          </Button>
                        </form>
                      </td>
                      <td className="py-2">
                        {dateBySessionId.get(row.class_session_id)?.deadline_at
                          ? new Date(dateBySessionId.get(row.class_session_id)!.deadline_at).toLocaleString()
                          : "-"}
                      </td>
                      <td className="py-2">{row.expected_submissions}</td>
                      <td className="py-2">{row.pending_count}</td>
                      <td className="py-2">{row.submitted_count}</td>
                      <td className="py-2">{row.reviewed_count}</td>
                      <td className="py-2">{row.submission_rate}% / {row.review_rate}%</td>
                    </tr>
                  ))}
                  {sessionsProgress.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-slate-500">
                        No sessions generated for this class yet.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              When admin changes a class date, the deadline is recalculated automatically by class deadline rule.
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
