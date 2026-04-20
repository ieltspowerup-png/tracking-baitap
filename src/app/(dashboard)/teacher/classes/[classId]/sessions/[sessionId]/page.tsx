import Link from "next/link";
import { notFound } from "next/navigation";

import { rejectSubmissionAction, reviewSubmissionAction } from "@/lib/actions/submissions";
import { ensureTeacherUser } from "@/lib/actions/_helpers";
import { createSignedFileUrl } from "@/lib/data/files";
import { getTeacherSessionSubmissions } from "@/lib/data/teacher";

import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

function rowClass(status: string) {
  if (status === "pending" || status === "late") return "bg-orange-50/60";
  if (status === "submitted") return "bg-blue-50/40";
  return "bg-emerald-50/30";
}

function statusPriority(status: string) {
  switch (status) {
    case "pending":
    case "late":
      return 0;
    case "submitted":
      return 1;
    case "rejected":
      return 2;
    case "reviewed":
    default:
      return 3;
  }
}

export default async function TeacherSessionSubmissionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string; sessionId: string }>;
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const { classId, sessionId } = await params;
  const query = await searchParams;
  const teacher = await ensureTeacherUser();
  const { classRoom, session, submissions } = await getTeacherSessionSubmissions(classId, sessionId, teacher.id);

  if (!classRoom || !session) {
    notFound();
  }

  const sortedSubmissions = [...submissions].sort((a, b) => {
    const priorityDiff = statusPriority(a.status) - statusPriority(b.status);
    if (priorityDiff !== 0) return priorityDiff;
    return a.fullName.localeCompare(b.fullName);
  });

  const fileUrlMap = new Map<string, string | null>();
  await Promise.all(
    sortedSubmissions.map(async (item) => {
      if (!item.filePath) {
        fileUrlMap.set(item.studentId, null);
        return;
      }
      fileUrlMap.set(item.studentId, await createSignedFileUrl(item.filePath));
    }),
  );

  const notSubmitted = sortedSubmissions.filter((item) => item.status === "pending" || item.status === "late").length;
  const waitingReview = sortedSubmissions.filter((item) => item.status === "submitted").length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold text-[#0F2343]">
          {classRoom.class_name} - Session {session.session_no}
        </h2>
        <Link href={`/teacher/classes/${classId}`} className="text-sm font-medium text-[#0F2343] underline">
          Back to sessions
        </Link>
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        <div className="rounded-xl bg-orange-100 px-3 py-2 text-orange-700">Not submitted: {notSubmitted}</div>
        <div className="rounded-xl bg-blue-100 px-3 py-2 text-blue-700">Waiting review: {waitingReview}</div>
      </div>

      {query.error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{query.error}</p> : null}
      {query.success ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{query.success}</p> : null}

      {submissions.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-sm text-slate-500">No students in this class.</CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {sortedSubmissions.map((item) => (
            <Card key={item.studentId} className={rowClass(item.status)}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                  <span>
                    {item.fullName} <span className="font-mono text-xs text-slate-500">({item.studentCode})</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={item.status} />
                    {item.isLateTag ? <StatusBadge status="late" /> : null}
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p><strong>Submitted at:</strong> {item.submittedAt ? new Date(item.submittedAt).toLocaleString() : "-"}</p>
                <p><strong>Reviewed at:</strong> {item.reviewedAt ? new Date(item.reviewedAt).toLocaleString() : "-"}</p>
                <p><strong>Text:</strong> {item.textAnswer?.trim() ? item.textAnswer.slice(0, 180) : "-"}</p>
                <p>
                  <strong>Link:</strong>{" "}
                  {item.linkUrl ? (
                    <a href={item.linkUrl} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                      {item.linkUrl}
                    </a>
                  ) : (
                    "-"
                  )}
                </p>
                {fileUrlMap.get(item.studentId) ? (
                  <p>
                    <a href={fileUrlMap.get(item.studentId) ?? "#"} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                      Open uploaded file
                    </a>
                  </p>
                ) : null}

                {item.submissionId ? (
                  <form action={reviewSubmissionAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="submission_id" value={item.submissionId} />
                    <input type="hidden" name="class_id" value={classId} />
                    <input type="hidden" name="class_session_id" value={sessionId} />
                    <Input name="teacher_comment" placeholder="Short comment" defaultValue={item.teacherComment ?? ""} className="max-w-sm" />
                    <Button
                      type="submit"
                      disabled={item.status === "reviewed" || item.status === "pending" || item.status === "late" || item.status === "rejected"}
                    >
                      Mark reviewed
                    </Button>
                    <Button
                      type="submit"
                      formAction={rejectSubmissionAction}
                      variant="destructive"
                      disabled={item.status === "reviewed" || item.status === "pending" || item.status === "late"}
                    >
                      Reject
                    </Button>
                  </form>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
