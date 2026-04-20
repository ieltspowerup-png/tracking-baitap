import Link from "next/link";
import { notFound } from "next/navigation";

import { logoutStudentAction } from "@/lib/actions/auth";
import { submitHomeworkAction } from "@/lib/actions/submissions";
import { requireStudent } from "@/lib/auth/guards";
import { createSignedFileUrl } from "@/lib/data/files";
import { getStudentSessionDetail } from "@/lib/data/student";

import { StatusBadge } from "@/components/common/status-badge";
import { StudentShell } from "@/components/layout/student-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export default async function StudentSessionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const { sessionId } = await params;
  const query = await searchParams;
  const studentSession = await requireStudent();
  const detail = await getStudentSessionDetail(studentSession.classId, studentSession.studentId, sessionId);

  if (!detail) {
    notFound();
  }

  const fileUrl = await createSignedFileUrl(detail.submission?.file_path ?? null);

  return (
    <StudentShell title={`Session ${detail.session.session_no}`} subtitle={detail.session.title} onLogout={logoutStudentAction}>
      <Link href="/student/portal" className="text-sm font-medium text-[#0F2343] underline">
        Back to sessions
      </Link>

      {query.error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{query.error}</p> : null}
      {query.success ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{query.success}</p> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Homework Instruction</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-slate-700">
          <p>{detail.session.homework_prompt ?? "No homework prompt"}</p>
          <p>Deadline: {new Date(detail.session.deadline_at).toLocaleString()}</p>
          <div className="flex items-center gap-2">
            <StatusBadge status={detail.status} />
            {detail.isLateTag ? <StatusBadge status="late" /> : null}
          </div>
          <p>Submitted at: {detail.submission?.submitted_at ? new Date(detail.submission.submitted_at).toLocaleString() : "-"}</p>
          <p>Reviewed at: {detail.submission?.reviewed_at ? new Date(detail.submission.reviewed_at).toLocaleString() : "-"}</p>
          {detail.submission?.teacher_comment ? (
            <p className="rounded-xl bg-[#F7F7F7] p-3 text-sm">Teacher comment: {detail.submission.teacher_comment}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card className={detail.isLocked ? "border-amber-300 bg-amber-50/60" : undefined}>
        <CardHeader>
          <CardTitle className="text-base">Submission</CardTitle>
        </CardHeader>
        <CardContent>
          {detail.isLocked ? (
            <p className="text-sm font-medium text-amber-700">This submission has been reviewed and is now locked.</p>
          ) : (
            <form action={submitHomeworkAction} className="space-y-4">
              <input type="hidden" name="class_session_id" value={detail.session.id} />

              <div className="space-y-1">
                <p className="text-sm font-medium text-[#0F2343]">Text answer</p>
                <Textarea name="text_answer" defaultValue={detail.submission?.text_answer ?? ""} placeholder="Write your answer" />
              </div>

              <div className="space-y-1">
                <p className="text-sm font-medium text-[#0F2343]">Link</p>
                <Input name="link_url" type="url" defaultValue={detail.submission?.link_url ?? ""} placeholder="https://..." />
              </div>

              <div className="space-y-1">
                <p className="text-sm font-medium text-[#0F2343]">File upload</p>
                <Input name="file" type="file" />
                {detail.submission?.file_path ? <p className="text-xs text-slate-500">Current file: {detail.submission.file_path}</p> : null}
                {fileUrl ? (
                  <p>
                    <a href={fileUrl} target="_blank" rel="noreferrer" className="text-xs font-medium text-blue-600 underline">
                      View uploaded file
                    </a>
                  </p>
                ) : null}
              </div>

              <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 p-3 backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:p-0">
                <Button type="submit" className="w-full sm:w-auto" size="lg">
                  Save submission
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </StudentShell>
  );
}
