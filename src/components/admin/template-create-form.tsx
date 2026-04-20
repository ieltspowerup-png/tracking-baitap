"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { Plus, Trash2 } from "lucide-react";

import { createTemplateAction } from "@/lib/actions/templates";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type SessionDraft = {
  id: string;
  title: string;
  prompt: string;
};

const createDraft = (): SessionDraft => ({
  id: crypto.randomUUID(),
  title: "",
  prompt: "",
});

export function TemplateCreateForm() {
  const [rows, setRows] = useState<SessionDraft[]>([createDraft()]);

  const sessionsJson = useMemo(
    () =>
      JSON.stringify(
        rows.map((row) => ({
          title: row.title,
          homeworkPrompt: row.prompt,
        })),
      ),
    [rows],
  );

  const sessionsText = useMemo(
    () =>
      rows
        .map((row) => `${row.title.trim()}${row.prompt.trim() ? ` | ${row.prompt.trim()}` : ""}`)
        .filter((line) => line.length > 0)
        .join("\n"),
    [rows],
  );

  function addRow() {
    setRows((prev) => [...prev, createDraft()]);
  }

  function removeRow(id: string) {
    setRows((prev) => {
      if (prev.length === 1) {
        return prev;
      }
      return prev.filter((row) => row.id !== id);
    });
  }

  function updateRow(id: string, key: "title" | "prompt", value: string) {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) {
          return row;
        }
        return { ...row, [key]: value };
      }),
    );
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter") {
      return;
    }

    if (!(event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      return;
    }

    event.preventDefault();
    const target = event.currentTarget;
    const { selectionStart, selectionEnd, value } = target;
    const nextValue = `${value.slice(0, selectionStart)}\n${value.slice(selectionEnd)}`;
    const cursor = selectionStart + 1;

    target.value = nextValue;
    target.setSelectionRange(cursor, cursor);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  }

  return (
    <form action={createTemplateAction} className="grid gap-3 md:grid-cols-2">
      <div className="space-y-1">
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" required />
      </div>

      <div className="space-y-1">
        <Label htmlFor="description">Description</Label>
        <Input id="description" name="description" />
      </div>

      <div className="space-y-2 md:col-span-2">
        <div className="flex items-center justify-between">
          <Label>Sessions</Label>
          <Button type="button" size="sm" variant="outline" onClick={addRow}>
            <Plus className="mr-1 size-4" />
            Add session
          </Button>
        </div>

        <div className="overflow-x-auto rounded-md border">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="w-16 px-3 py-2 text-left font-medium text-slate-600">#</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Session title</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Homework prompt</th>
                <th className="w-20 px-3 py-2 text-left font-medium text-slate-600">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id} className="border-t">
                  <td className="px-3 py-2 text-slate-500">{index + 1}</td>
                  <td className="px-3 py-2">
                    <Textarea
                      value={row.title}
                      onChange={(event) => updateRow(row.id, "title", event.target.value)}
                      onKeyDown={handleTextareaKeyDown}
                      placeholder="Session title"
                      rows={1}
                      className="min-h-0 resize-y"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Textarea
                      value={row.prompt}
                      onChange={(event) => updateRow(row.id, "prompt", event.target.value)}
                      onKeyDown={handleTextareaKeyDown}
                      placeholder="Homework prompt"
                      rows={1}
                      className="min-h-0 resize-y"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0"
                      onClick={() => removeRow(row.id)}
                      disabled={rows.length === 1}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <input type="hidden" name="sessions_json" value={sessionsJson} />
        <input type="hidden" name="sessions_text" value={sessionsText} />
        <p className="text-xs text-slate-500">
          Mỗi buổi là 1 dòng. Nhấn Ctrl+Enter (hoặc Cmd+Enter trên Mac) để xuống dòng trong ô.
        </p>
      </div>

      <div className="md:col-span-2">
        <Button type="submit">Create template</Button>
      </div>
    </form>
  );
}
