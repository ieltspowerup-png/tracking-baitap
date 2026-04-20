import Link from "next/link";
import { notFound } from "next/navigation";

import { ensureTeacherUser } from "@/lib/actions/_helpers";
import { listTeacherClassSessions } from "@/lib/data/teacher";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/common/status-badge";

export default async function TeacherClassSessionsPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params;
  const teacher = await ensureTeacherUser();
  const { classRoom, sessions } = await listTeacherClassSessions(classId, teacher.id);

  if (!classRoom) {
    notFound();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold text-[#0F2343]">{classRoom.class_name} - Sessions</h2>
        <Link href={`/teacher/classes/${classId}/board`} className="text-sm font-medium text-[#0F2343] underline">
          Open status board
        </Link>
      </div>

      {sessions.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-sm text-slate-500">No sessions in this class.</CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => (
            <Card key={session.id}>
              <CardHeader>
                <CardTitle className="text-base">
                  Session {session.session_no}: {session.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-slate-600">
                <p>Class date: {session.class_date}</p>
                <p>Deadline: {new Date(session.deadline_at).toLocaleString()}</p>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge status="submitted" />
                  <span>{session.submitted_count}</span>
                  <StatusBadge status="pending" />
                  <span>{session.pending_count}</span>
                  <StatusBadge status="reviewed" />
                  <span>{session.reviewed_count}</span>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">Biểu đồ tiến độ buổi học</p>
                  <div className="flex h-2 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="bg-blue-500"
                      style={{
                        width: `${Math.min(
                          100,
                          session.submitted_count + session.pending_count + session.reviewed_count === 0
                            ? 0
                            : (session.submitted_count /
                                (session.submitted_count + session.pending_count + session.reviewed_count)) *
                                100,
                        )}%`,
                      }}
                    />
                    <div
                      className="bg-orange-400"
                      style={{
                        width: `${Math.min(
                          100,
                          session.submitted_count + session.pending_count + session.reviewed_count === 0
                            ? 0
                            : (session.pending_count /
                                (session.submitted_count + session.pending_count + session.reviewed_count)) *
                                100,
                        )}%`,
                      }}
                    />
                    <div
                      className="bg-emerald-500"
                      style={{
                        width: `${Math.min(
                          100,
                          session.submitted_count + session.pending_count + session.reviewed_count === 0
                            ? 0
                            : (session.reviewed_count /
                                (session.submitted_count + session.pending_count + session.reviewed_count)) *
                                100,
                        )}%`,
                      }}
                    />
                  </div>
                </div>
                <Link href={`/teacher/classes/${classId}/sessions/${session.id}`} className="text-sm font-medium text-[#0F2343] underline">
                  Review submissions
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
