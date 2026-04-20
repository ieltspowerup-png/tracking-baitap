import Link from "next/link";

import { logoutStudentAction } from "@/lib/actions/auth";
import { requireStudent } from "@/lib/auth/guards";
import { getStudentPortalSummary } from "@/lib/data/student";

import { StatusBadge } from "@/components/common/status-badge";
import { StudentShell } from "@/components/layout/student-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type RingSegment = { label: string; count: number; color: string };

function computeClassOverview(cards: Awaited<ReturnType<typeof getStudentPortalSummary>>["cards"]) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let notSubmitted = 0;
  let submitted = 0;
  let rejected = 0;
  let notLearned = 0;

  for (const card of cards) {
    const classDate = new Date(card.classDate);
    classDate.setHours(0, 0, 0, 0);

    if (classDate.getTime() > today.getTime()) {
      notLearned += 1;
      continue;
    }

    if (card.submissionStatus === "rejected") {
      rejected += 1;
      continue;
    }

    if (card.status === "submitted" || card.status === "reviewed") {
      submitted += 1;
      continue;
    }

    notSubmitted += 1;
  }

  return { notSubmitted, submitted, rejected, notLearned };
}

function buildRingStyle(segments: RingSegment[]) {
  const total = segments.reduce((sum, segment) => sum + segment.count, 0);
  if (total === 0) {
    return { background: "conic-gradient(#e2e8f0 0deg 360deg)" };
  }

  let current = 0;
  const stops: string[] = [];

  for (const segment of segments) {
    if (segment.count <= 0) {
      continue;
    }

    const start = current;
    const end = current + (segment.count / total) * 360;
    stops.push(`${segment.color} ${start}deg ${end}deg`);
    current = end;
  }

  return { background: `conic-gradient(${stops.join(",")})` };
}

export default async function StudentPortalPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const query = await searchParams;
  const session = await requireStudent();
  const data = await getStudentPortalSummary(session.classId, session.studentId);

  const overview = computeClassOverview(data.cards);
  const ringSegments: RingSegment[] = [
    { label: "Chưa nộp", count: overview.notSubmitted, color: "#9ca3af" },
    { label: "Đã nộp", count: overview.submitted, color: "#3b82f6" },
    { label: "Bị reject", count: overview.rejected, color: "#ef4444" },
    { label: "Chưa học", count: overview.notLearned, color: "#d1d5db" },
  ];

  const learnedSessions = Math.max(0, data.cards.length - overview.notLearned);
  const notSubmittedRate = learnedSessions === 0 ? 0 : Math.round((overview.notSubmitted / learnedSessions) * 100);
  const notifications = data.notifications;

  return (
    <StudentShell
      title="Homework Sessions"
      subtitle={`${data.student.full_name} (${data.student.student_code})`}
      onLogout={logoutStudentAction}
    >
      {query.error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{query.error}</p> : null}
      {query.success ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{query.success}</p> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tổng quan lớp</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center gap-4">
          <div className="relative h-24 w-24 shrink-0 rounded-full" style={buildRingStyle(ringSegments)}>
            <div className="absolute inset-[14px] rounded-full bg-white" />
          </div>
          <div className="grid gap-1 text-sm text-slate-600">
            <p>Chưa nộp: {overview.notSubmitted} ({notSubmittedRate}%)</p>
            <p>Đã nộp: {overview.submitted}</p>
            <p>Bị reject: {overview.rejected}</p>
            <p>Chưa học: {overview.notLearned}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Thông báo</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {notifications.length === 0 ? (
            <p className="text-slate-500">Chưa có thông báo mới trong 3 ngày gần nhất.</p>
          ) : (
            notifications.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="font-medium text-[#0F2343]">Buổi {item.sessionNo}: {item.title}</p>
                  <StatusBadge status={(item.submissionStatus as "reviewed" | "rejected") ?? "reviewed"} />
                </div>
                <p className="text-xs text-slate-500">{item.reviewedAt ? new Date(item.reviewedAt).toLocaleString() : "-"}</p>
                {item.teacherComment ? <p className="mt-1 text-slate-700">{item.teacherComment}</p> : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {data.cards.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-sm text-slate-500">Chưa có buổi học nào.</CardContent>
        </Card>
      ) : (
        data.cards.map((card) => (
          <Card key={card.id} className="overflow-hidden">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.12em] text-slate-500">Buổi {card.sessionNo}</p>
                  <CardTitle className="mt-1 text-base">{card.title}</CardTitle>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <StatusBadge status={card.status} />
                  {card.isLateTag ? <StatusBadge status="late" /> : null}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-slate-600">
              <p>Hạn nộp: {new Date(card.deadlineAt).toLocaleString()}</p>
              <p>Đã nộp lúc: {card.submittedAt ? new Date(card.submittedAt).toLocaleString() : "-"}</p>
              <Link href={`/student/portal/session/${card.id}`}>
                <Button className="mt-2 w-full" size="lg">
                  {card.status === "pending" || card.status === "late" || card.status === "rejected" ? "Nộp bài" : "Xem bài"}
                </Button>
              </Link>
            </CardContent>
          </Card>
        ))
      )}
    </StudentShell>
  );
}
