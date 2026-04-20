import Link from "next/link";
import { notFound } from "next/navigation";

import { ensureTeacherUser } from "@/lib/actions/_helpers";
import { getTeacherClassStatusBoard } from "@/lib/data/teacher";

import { StatusBadge } from "@/components/common/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function TeacherClassStatusBoardPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params;
  const teacher = await ensureTeacherUser();
  const { classRoom, sessions, rows } = await getTeacherClassStatusBoard(classId, teacher.id);

  if (!classRoom) {
    notFound();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold text-[#0F2343]">{classRoom.class_name} - Submission Status Board</h2>
        <Link href={`/teacher/classes/${classId}`} className="text-sm font-medium text-[#0F2343] underline">
          Back to sessions
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Overview table by student x session</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-600">
                  <th className="sticky left-0 z-10 bg-white py-2 pr-3">Student</th>
                  {sessions.map((session) => (
                    <th key={session.id} className="min-w-[140px] py-2 pr-3">
                      S{session.session_no}
                      <div className="text-xs text-slate-500">{session.class_date}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.studentId} className="border-b border-slate-100">
                    <td className="sticky left-0 z-10 bg-white py-2 pr-3">
                      <div>{row.fullName}</div>
                      <div className="font-mono text-xs text-slate-500">{row.studentCode}</div>
                    </td>
                    {row.cells.map((cell) => (
                      <td key={cell.sessionId} className="py-2 pr-3">
                        <StatusBadge status={cell.status} />
                      </td>
                    ))}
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
