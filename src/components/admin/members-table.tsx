"use client";

import { useMemo, useState } from "react";

import {
  bulkAddStudentsToClassAction,
  bulkDeleteStudentsAction,
  bulkRemoveStudentsFromClassAction,
  deleteStudentAction,
  resetStudentPinAction,
  setStudentPinAction,
} from "@/lib/actions/students";
import { deleteTeacherAction, resetTeacherPasswordAction } from "@/lib/actions/teachers";

import { ConfirmSubmitButton } from "@/components/common/confirm-submit-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type MemberRecord = {
  id: string;
  role: "student" | "teacher";
  full_name: string;
  account: string;
  credential: string | null;
  is_active: boolean;
  created_at: string;
  class_names: string[];
  class_ids: string[];
};

type ClassOption = {
  id: string;
  class_name: string;
};

type SortValue = "newest" | "oldest" | "name_asc" | "name_desc" | "account_asc" | "account_desc";

function downloadCsv(rows: MemberRecord[]) {
  const headers = ["role", "full_name", "account", "credential", "status", "classes", "created_at"];
  const lines = rows.map((row) => {
    const cells = [
      row.role,
      row.full_name,
      row.account,
      row.credential ?? "",
      row.is_active ? "active" : "inactive",
      row.class_names.join(" | "),
      row.created_at,
    ];
    return cells.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",");
  });

  const csv = [headers.join(","), ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `members-filtered-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function MembersTable({ members, classes }: { members: MemberRecord[]; classes: ClassOption[] }) {
  const [keyword, setKeyword] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "student" | "teacher">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [sort, setSort] = useState<SortValue>("newest");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [targetClassId, setTargetClassId] = useState("");

  const filteredRows = useMemo(() => {
    const lowerKeyword = keyword.trim().toLowerCase();
    const rows = members.filter((member) => {
      const matchesKeyword =
        lowerKeyword.length === 0
          ? true
          : member.full_name.toLowerCase().includes(lowerKeyword) ||
            member.account.toLowerCase().includes(lowerKeyword) ||
            member.role.toLowerCase().includes(lowerKeyword);

      const matchesRole = roleFilter === "all" ? true : member.role === roleFilter;
      const matchesStatus =
        statusFilter === "all" ? true : statusFilter === "active" ? member.is_active : !member.is_active;
      const matchesClass = classFilter === "all" ? true : member.class_ids.includes(classFilter);

      return matchesKeyword && matchesRole && matchesStatus && matchesClass;
    });

    rows.sort((a, b) => {
      switch (sort) {
        case "oldest":
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        case "name_asc":
          return a.full_name.localeCompare(b.full_name);
        case "name_desc":
          return b.full_name.localeCompare(a.full_name);
        case "account_asc":
          return a.account.localeCompare(b.account);
        case "account_desc":
          return b.account.localeCompare(a.account);
        case "newest":
        default:
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
    });

    return rows;
  }, [members, keyword, roleFilter, statusFilter, classFilter, sort]);

  const selectableRows = filteredRows.filter((item) => item.role === "student");
  const selectedStudentIds = Object.entries(selected)
    .filter(([, checked]) => checked)
    .map(([id]) => id)
    .filter((id) => selectableRows.some((item) => item.id === id));

  const allVisibleStudentsChecked =
    selectableRows.length > 0 && selectableRows.every((row) => selected[row.id]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
        <Input placeholder="Search name/account/role" value={keyword} onChange={(event) => setKeyword(event.target.value)} />

        <Select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value as "all" | "student" | "teacher")}>
          <option value="all">All roles</option>
          <option value="student">Student</option>
          <option value="teacher">Teacher</option>
        </Select>

        <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "all" | "active" | "inactive")}>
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
          <option value="account_asc">Account A-Z</option>
          <option value="account_desc">Account Z-A</option>
        </Select>

        <Button type="button" variant="outline" onClick={() => downloadCsv(filteredRows)}>
          Export CSV ({filteredRows.length})
        </Button>
      </div>

      {selectedStudentIds.length > 0 ? (
        <form className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-orange-200 bg-[#fff2ec] p-3">
          <Select value={targetClassId} onChange={(event) => setTargetClassId(event.target.value)}>
            <option value="">Select class to add/remove</option>
            {classes.map((classItem) => (
              <option key={classItem.id} value={classItem.id}>
                {classItem.class_name}
              </option>
            ))}
          </Select>

          <input type="hidden" name="class_id" value={targetClassId} />
          {selectedStudentIds.map((id) => (
            <input key={id} type="hidden" name="student_ids" value={id} readOnly />
          ))}

          <Button type="submit" formAction={bulkAddStudentsToClassAction} disabled={!targetClassId || selectedStudentIds.length === 0}>
            Bulk add {selectedStudentIds.length} students
          </Button>
          <Button
            type="submit"
            variant="outline"
            formAction={bulkRemoveStudentsFromClassAction}
            disabled={!targetClassId || selectedStudentIds.length === 0}
          >
            Bulk remove {selectedStudentIds.length} students
          </Button>
          <ConfirmSubmitButton
            type="submit"
            variant="destructive"
            formAction={bulkDeleteStudentsAction}
            confirmMessage={`Delete ${selectedStudentIds.length} selected students?`}
            disabled={selectedStudentIds.length === 0}
          >
            Bulk delete {selectedStudentIds.length} students
          </ConfirmSubmitButton>
        </form>
      ) : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">
              <Checkbox
                checked={allVisibleStudentsChecked}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setSelected((prev) => {
                    const next = { ...prev };
                    for (const row of selectableRows) {
                      next[row.id] = checked;
                    }
                    return next;
                  });
                }}
              />
            </TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Account</TableHead>
            <TableHead>Password/PIN</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Classes</TableHead>
            <TableHead>Created</TableHead>
            <TableHead>Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredRows.map((row) => (
            <TableRow key={`${row.role}-${row.id}`}>
              <TableCell>
                <Checkbox
                  checked={Boolean(selected[row.id])}
                  disabled={row.role !== "student"}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSelected((prev) => ({ ...prev, [row.id]: checked }));
                  }}
                />
              </TableCell>
              <TableCell className="capitalize">{row.role}</TableCell>
              <TableCell>{row.full_name}</TableCell>
              <TableCell className="font-mono text-xs">{row.account || "-"}</TableCell>
              <TableCell className="font-mono text-xs">{row.credential ?? "Chưa có"}</TableCell>
              <TableCell>{row.is_active ? "active" : "inactive"}</TableCell>
              <TableCell>{row.class_names.join(", ") || "-"}</TableCell>
              <TableCell>{new Date(row.created_at).toLocaleDateString()}</TableCell>
              <TableCell>
                {row.role === "student" ? (
                  <div className="space-y-2">
                    <form action={setStudentPinAction} className="flex items-center gap-2">
                      <input type="hidden" name="student_id" value={row.id} />
                      <input type="hidden" name="student_code" value={row.account} />
                      <Input
                        name="pin"
                        defaultValue={row.credential ?? ""}
                        className="h-8 w-24 text-xs"
                        inputMode="numeric"
                        pattern="[0-9]{4,10}"
                        required
                      />
                      <Button type="submit" size="sm" variant="outline">
                        Save PIN
                      </Button>
                    </form>
                    <form action={resetStudentPinAction}>
                      <input type="hidden" name="student_id" value={row.id} />
                      <input type="hidden" name="student_code" value={row.account} />
                      <Button type="submit" size="sm" variant="outline">
                        Reset PIN
                      </Button>
                    </form>
                    <form action={deleteStudentAction}>
                      <input type="hidden" name="student_id" value={row.id} />
                      <input type="hidden" name="student_code" value={row.account} />
                      <ConfirmSubmitButton size="sm" variant="destructive" type="submit" confirmMessage="Delete this student?">
                        Delete
                      </ConfirmSubmitButton>
                    </form>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <form action={resetTeacherPasswordAction} className="flex items-center gap-2">
                      <input type="hidden" name="teacher_id" value={row.id} />
                      <input type="hidden" name="teacher_account" value={row.account} />
                      <Input
                        name="new_password"
                        defaultValue={row.credential ?? ""}
                        minLength={8}
                        className="h-8 w-32 text-xs"
                        required
                      />
                      <Button type="submit" size="sm" variant="outline">
                        Save password
                      </Button>
                    </form>
                    <form action={deleteTeacherAction}>
                      <input type="hidden" name="teacher_id" value={row.id} />
                      <input type="hidden" name="teacher_account" value={row.account} />
                      <input type="hidden" name="from_members" value="1" />
                      <ConfirmSubmitButton size="sm" variant="destructive" type="submit" confirmMessage="Delete this teacher?">
                        Delete
                      </ConfirmSubmitButton>
                    </form>
                  </div>
                )}
              </TableCell>
            </TableRow>
          ))}
          {filteredRows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={9} className="py-6 text-center text-slate-500">
                No members match the current filters.
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </div>
  );
}
