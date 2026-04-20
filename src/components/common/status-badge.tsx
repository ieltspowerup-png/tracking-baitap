import { Badge } from "@/components/ui/badge";

type StatusValue = "pending" | "late" | "submitted" | "reviewed" | "rejected";

const styles: Record<StatusValue, string> = {
  pending: "border border-slate-300 bg-slate-200 text-slate-700",
  late: "border border-orange-300 bg-orange-100 text-orange-700",
  submitted: "border border-blue-300 bg-blue-100 text-blue-700",
  reviewed: "border border-emerald-300 bg-emerald-100 text-emerald-700",
  rejected: "border border-red-300 bg-red-100 text-red-700",
};

const labels: Record<StatusValue, string> = {
  pending: "Chưa nộp",
  late: "Trễ",
  submitted: "Đã nộp",
  reviewed: "Đã chấm",
  rejected: "Bị reject",
};

export function StatusBadge({ status }: { status: StatusValue }) {
  return <Badge className={styles[status]}>{labels[status]}</Badge>;
}
