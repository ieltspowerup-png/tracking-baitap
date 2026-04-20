import Link from "next/link";

import { AdminClassesTable } from "@/components/admin/admin-classes-table";
import { listClassesWithTeacher } from "@/lib/data/admin";
import { getAdminClassOverview } from "@/lib/data/progress";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default async function AdminClassesPage() {
  const [classes, classMeta] = await Promise.all([getAdminClassOverview(), listClassesWithTeacher()]);
  const metaById = new Map(classMeta.map((item) => [item.id, item]));
  const mergedRows = classes.map((item) => ({
    ...item,
    teacher_name: metaById.get(item.class_id)?.teacher_name ?? "-",
    start_date: metaById.get(item.class_id)?.start_date ?? "-",
    is_archived: Boolean(metaById.get(item.class_id)?.is_archived),
    lifecycle_status: String(metaById.get(item.class_id)?.lifecycle_status ?? "active"),
    created_at: metaById.get(item.class_id)?.created_at ?? "",
  }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold text-[#0F2343]">Classes</h2>
        <Link href="/admin/classes/new">
          <Button>Create class</Button>
        </Link>
      </div>

      {classes.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-sm text-slate-500">No classes yet.</CardContent>
        </Card>
      ) : (
        <AdminClassesTable rows={mergedRows} />
      )}
    </div>
  );
}
