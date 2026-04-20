import { NextResponse } from "next/server";

import { getAdminStudentsProgress } from "@/lib/data/progress";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function GET(request: Request, context: { params: Promise<{ classId: string }> }) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "admin") {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { classId } = await context.params;
  const { data: classRow, error: classError } = await supabaseAdmin
    .from("classes")
    .select("id, class_name")
    .eq("id", classId)
    .single();

  if (classError || !classRow) {
    return NextResponse.redirect(new URL("/admin/classes?error=Class%20not%20found", request.url));
  }

  const rows = await getAdminStudentsProgress(classId);

  const htmlRows = rows
    .map((row) => {
      const total = row.pending + row.late + row.submitted + row.reviewed;
      const completed = row.submitted + row.reviewed;
      const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
      return `<tr>
        <td>${escapeHtml(row.fullName)}</td>
        <td>${escapeHtml(row.studentCode)}</td>
        <td>${row.pending}</td>
        <td>${row.late}</td>
        <td>${row.submitted}</td>
        <td>${row.reviewed}</td>
        <td>${completionRate}%</td>
      </tr>`;
    })
    .join("");

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <style>
      table { border-collapse: collapse; width: 100%; font-family: Arial, sans-serif; }
      th, td { border: 1px solid #d1d5db; padding: 8px; font-size: 12px; }
      th { background: #f3f4f6; text-align: left; }
    </style>
  </head>
  <body>
    <h3>Students Progress - ${escapeHtml(classRow.class_name)}</h3>
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Code</th>
          <th>Pending</th>
          <th>Late</th>
          <th>Submitted</th>
          <th>Reviewed</th>
          <th>Completion %</th>
        </tr>
      </thead>
      <tbody>${htmlRows}</tbody>
    </table>
  </body>
</html>`;

  const safeName = classRow.class_name.replaceAll(/[^\w\-]+/g, "-").replaceAll(/-+/g, "-").toLowerCase();
  const filename = `students-progress-${safeName}.xls`;

  return new NextResponse(html, {
    headers: {
      "Content-Type": "application/vnd.ms-excel; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
