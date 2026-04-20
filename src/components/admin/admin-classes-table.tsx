"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type ClassRow = {
  class_id: string;
  class_name: string;
  total_students: number;
  submitted_count: number;
  pending_count: number;
  reviewed_count: number;
  submission_rate: number;
  review_rate: number;
  teacher_name: string;
  start_date: string;
  is_archived: boolean;
  lifecycle_status?: string;
  created_at: string;
};

type SortValue = "newest" | "oldest" | "name_asc" | "name_desc" | "submission_desc" | "review_desc";

export function AdminClassesTable({ rows }: { rows: ClassRow[] }) {
  const [keyword, setKeyword] = useState("");
  const [sort, setSort] = useState<SortValue>("newest");

  const filteredRows = useMemo(() => {
    const lower = keyword.trim().toLowerCase();
    const list = rows.filter((row) => {
      if (!lower) return true;
      return row.class_name.toLowerCase().includes(lower) || row.teacher_name.toLowerCase().includes(lower);
    });

    list.sort((a, b) => {
      switch (sort) {
        case "oldest":
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        case "name_asc":
          return a.class_name.localeCompare(b.class_name);
        case "name_desc":
          return b.class_name.localeCompare(a.class_name);
        case "submission_desc":
          return b.submission_rate - a.submission_rate;
        case "review_desc":
          return b.review_rate - a.review_rate;
        case "newest":
        default:
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
    });

    return list;
  }, [rows, keyword, sort]);

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        <Input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="Search class by name or teacher"
        />
        <Select value={sort} onChange={(event) => setSort(event.target.value as SortValue)}>
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="name_asc">Class name A-Z</option>
          <option value="name_desc">Class name Z-A</option>
          <option value="submission_desc">Highest submission rate</option>
          <option value="review_desc">Highest review rate</option>
        </Select>
        <p className="self-center text-sm text-slate-500">Showing: {filteredRows.length} classes</p>
      </div>

      <div className="overflow-auto rounded-2xl border border-slate-200">
        <table className="w-full min-w-[980px] text-sm">
          <thead className="sticky top-0 z-10 bg-[#F7F7F7]">
            <tr className="border-b border-slate-200 text-left text-slate-600">
              <th className="px-3 py-2">Class</th>
              <th className="px-3 py-2">Teacher</th>
              <th className="px-3 py-2">Start date</th>
              <th className="px-3 py-2">Students</th>
              <th className="px-3 py-2">Submission rate</th>
              <th className="px-3 py-2">Review rate</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Detail</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((row) => {
              const lifecycle = row.is_archived ? "archived" : row.lifecycle_status ?? "active";
              return (
                <tr key={row.class_id} className="border-b border-slate-100">
                  <td className="px-3 py-2 font-medium text-[#0F2343]">{row.class_name}</td>
                  <td className="px-3 py-2">{row.teacher_name}</td>
                  <td className="px-3 py-2">{row.start_date ?? "-"}</td>
                  <td className="px-3 py-2">{row.total_students}</td>
                  <td className="px-3 py-2">
                    <div className="space-y-1">
                      <p className="text-xs text-slate-600">{row.submission_rate}%</p>
                      <div className="h-2 rounded-full bg-slate-200">
                        <div className="h-2 rounded-full bg-blue-500" style={{ width: `${row.submission_rate}%` }} />
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="space-y-1">
                      <p className="text-xs text-slate-600">{row.review_rate}%</p>
                      <div className="h-2 rounded-full bg-slate-200">
                        <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${row.review_rate}%` }} />
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {lifecycle === "archived" ? (
                      <span className="rounded-full bg-slate-200 px-2 py-1 text-xs font-medium text-slate-700">Archived</span>
                    ) : lifecycle === "done" ? (
                      <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-700">Done</span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700">Active</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <Link href={`/admin/classes/${row.class_id}`} className="text-sm font-medium text-[#0F2343] underline">
                      View
                    </Link>
                  </td>
                </tr>
              );
            })}
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                  No classes found.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
