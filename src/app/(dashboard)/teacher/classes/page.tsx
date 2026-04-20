import Link from "next/link";

import { ensureTeacherUser } from "@/lib/actions/_helpers";
import { listTeacherClasses } from "@/lib/data/teacher";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function TeacherClassesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const params = await searchParams;
  const teacher = await ensureTeacherUser();
  const classes = await listTeacherClasses(teacher.id);
  const totalClasses = classes.length;

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-semibold text-[#0F2343]">My Classes</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-slate-500">Tổng lớp đang phụ trách</p>
            <p className="text-2xl font-semibold text-[#0F2343]">{totalClasses}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-slate-500">Mức độ tải công việc</p>
            <div className="mt-2 h-2 rounded-full bg-slate-200">
              <div
                className="h-2 rounded-full bg-[#FF4600]"
                style={{ width: `${Math.min(100, totalClasses * 12)}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {params.error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{params.error}</p> : null}
      {params.success ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{params.success}</p> : null}

      {classes.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-sm text-slate-500">No class assigned yet.</CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {classes.map((classRoom) => (
            <Card key={classRoom.id}>
              <CardHeader>
                <CardTitle className="text-lg">{classRoom.class_name}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-slate-600">Start date: {classRoom.start_date}</p>
                <div>
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-medium ${
                      classRoom.lifecycle_status === "done"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {classRoom.lifecycle_status === "done" ? "Done (30-day review window)" : "Active"}
                  </span>
                </div>
                <Link href={`/teacher/classes/${classRoom.id}`}>
                  <Button variant="outline">Open sessions</Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
