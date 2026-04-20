"use client";

import { useActionState } from "react";

import {
  createStudentAction,
  importStudentsCsvAction,
  type StudentCreateState,
} from "@/lib/actions/students";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const initialState: StudentCreateState = {
  ok: true,
  message: "",
  generated: [],
};

export function StudentAdminPanel() {
  const [createState, createAction, createPending] = useActionState(createStudentAction, initialState);
  const [importState, importAction, importPending] = useActionState(importStudentsCsvAction, initialState);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Create Student</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <form action={createAction} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="full_name">Full name</Label>
              <Input id="full_name" name="full_name" placeholder="Nguyen Van A" required />
            </div>
            <Button type="submit" disabled={createPending}>
              {createPending ? "Creating..." : "Create student"}
            </Button>
          </form>

          {createState.message ? (
            <p className={`text-sm ${createState.ok ? "text-emerald-700" : "text-red-600"}`}>{createState.message}</p>
          ) : null}

          {createState.generated.map((item) => (
            <div key={item.studentCode} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-sm">
              <p>
                <strong>{item.fullName}</strong>
              </p>
              <p>student_code: {item.studentCode}</p>
              <p>PIN: {item.pin}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">CSV Import</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <form action={importAction} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="csv_text">Paste CSV or line-by-line names</Label>
              <Textarea id="csv_text" name="csv_text" placeholder="full_name&#10;Tran Thi B&#10;Le Van C" required />
            </div>
            <Button type="submit" disabled={importPending}>
              {importPending ? "Importing..." : "Import students"}
            </Button>
          </form>

          {importState.message ? (
            <p className={`text-sm ${importState.ok ? "text-emerald-700" : "text-red-600"}`}>{importState.message}</p>
          ) : null}

          {importState.generated.length > 0 ? (
            <div className="max-h-64 space-y-2 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2 text-sm">
              {importState.generated.map((item) => (
                <div key={item.studentCode} className="rounded border border-slate-200 bg-white p-2">
                  <p>
                    <strong>{item.fullName}</strong>
                  </p>
                  <p>student_code: {item.studentCode}</p>
                  <p>PIN: {item.pin}</p>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
