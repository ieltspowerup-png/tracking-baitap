"use client";

import { useMemo, useState } from "react";

import { bulkAddStudentsToClassAction, bulkRemoveStudentsFromClassAction } from "@/lib/actions/students";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type StudentRecord = {
  id: string;
  full_name: string;
  student_code: string;
  is_active: boolean;
  created_at: string;
  class_students: { class_id: string; classes: { id: string; class_name: string }[] | null }[];
  student_pin_snapshots?: { current_pin: string; updated_at: string }[] | null;
};

type ClassOption = {
  id: string;
  class_name: string;
};

type SortValue = "newest" | "oldest" | "name_asc" | "name_desc" | "code_asc" | "code_desc";

function normalizeClassNames(student: StudentRecord): string[] {
  return student.class_students
    .map((entry) => entry.classes?.[0]?.class_name)
    .filter((value): value is string => Boolean(value));
}

function downloadCsv(rows: StudentRecord[]) {
  const headers = ["full_name", "student_code", "pin", "status", "classes", "created_at"];
  const lines = rows.map((row) => {
    const latestPin = row.student_pin_snapshots?.[0]?.current_pin ?? "";
    const cells = [
      row.full_name,
      row.student_code,
      latestPin,
      row.is_active ? "active" : "inactive",
      normalizeClassNames(row).join(" | "),
      row.created_at,
    ];
    return cells.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",");
  });

  const csv = [headers.join(","), ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `students-filtered-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function StudentsTable({ students, classes }: { students: StudentRecord[]; classes: ClassOption[] }) {
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [sort, setSort] = useState<SortValue>("newest");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [targetClassId, setTargetClassId] = useState("");

  const filteredRows = useMemo(() => {
    const lowerKeyword = keyword.trim().toLowerCase();

    const rows = students.filter((student) => {
      const matchesKeyword =
        lowerKeyword.length === 0
          ? true
          : student.full_name.toLowerCase().includes(lowerKeyword) || student.student_code.toLowerCase().includes(lowerKeyword);

      const matchesStatus =
        statusFilter === "all" ? true : statusFilter === "active" ? student.is_active : !student.is_active;

      const matchesClass = classFilter === "all" ? true : student.class_students.some((entry) => entry.class_id === classFilter);

      return matchesKeyword && matchesStatus && matchesClass;
    });

    rows.sort((a, b) => {
      switch (sort) {
        case "oldest":
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        case "name_asc":
          return a.full_name.localeCompare(b.full_name);
        case "name_desc":
          return b.full_name.localeCompare(a.full_name);
        case "code_asc":
          return a.student_code.localeCompare(b.student_code);
        case "code_desc":
          return b.student_code.localeCompare(a.student_code);
        case "newest":
        default:
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
    });

    return rows;
  }, [students, keyword, statusFilter, classFilter, sort]);

  const selectedIds = useMemo(
    () => Object.entries(selected).filter(([, checked]) => checked).map(([id]) => id),
    [selected],
  );

  const allVisibleChecked = filteredRows.length > 0 && filteredRows.every((row) => selected[row.id]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <Input placeholder="Search by name/code" value={keyword} onChange={(event) => setKeyword(event.target.value)} />

        <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "all" | "active" | "inactive") }>
          <option value="all">All status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </Select>

        <Select value={classFilter} onChange={(event) => setClassFilter(event.target.value)}>
          <option value="all">All classes</option>
          {classes.map((classItem) => (
            <option key={classItem.id} value={classItem.id}>
              {classItem.class_name}
            </option>
          ))}
        </Select>

        <Select value={sort} onChange={(event) => setSort(event.target.value as SortValue)}>
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="name_asc">Name A-Z</option>
          <option value="name_desc">Name Z-A</option>
          <option value="code_asc">Code A-Z</option>
          <option value="code_desc">Code Z-A</option>
        </Select>

        <Button type="button" variant="outline" onClick={() => downloadCsv(filteredRows)}>
          Export CSV ({filteredRows.length})
        </Button>
      </div>

      {selectedIds.length > 0 ? (
        <form
          className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-orange-200 bg-[#fff2ec] p-3"
        >
          <Select value={targetClassId} onChange={(event) => setTargetClassId(event.target.value)}>
            <option value="">Select class to add/remove</option>
            {classes.map((classItem) => (
              <option key={classItem.id} value={classItem.id}>
                {classItem.class_name}
              </option>
            ))}
          </Select>

          <input type="hidden" name="class_id" value={targetClassId} />
          {selectedIds.map((id) => (
            <input key={id} type="hidden" name="student_ids" value={id} readOnly />
          ))}

          <Button type="submit" formAction={bulkAddStudentsToClassAction} disabled={!targetClassId || selectedIds.length === 0}>
            Bulk add {selectedIds.length} selected
          </Button>
          <Button
            type="submit"
            variant="outline"
            formAction={bulkRemoveStudentsFromClassAction}
            disabled={!targetClassId || selectedIds.length === 0}
          >
            Bulk remove {selectedIds.length} selected
          </Button>
        </form>
      ) : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">
              <Checkbox
                checked={allVisibleChecked}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setSelected((prev) => {
                    const next = { ...prev };
                    for (const row of filteredRows) {
                      next[row.id] = checked;
                    }
                    return next;
                  });
                }}
              />
            </TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Student code</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Classes</TableHead>
            <TableHead>Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredRows.map((student) => (
            <TableRow key={student.id}>
              <TableCell>
                <Checkbox
                  checked={Boolean(selected[student.id])}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSelected((prev) => ({ ...prev, [student.id]: checked }));
                  }}
                />
              </TableCell>
              <TableCell>{student.full_name}</TableCell>
              <TableCell className="font-mono">{student.student_code}</TableCell>
              <TableCell>{student.is_active ? "active" : "inactive"}</TableCell>
              <TableCell>{normalizeClassNames(student).join(", ") || "-"}</TableCell>
              <TableCell>{new Date(student.created_at).toLocaleDateString()}</TableCell>
            </TableRow>
          ))}
          {filteredRows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="py-6 text-center text-slate-500">
                No students match the current filters.
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </div>
  );
}
