"use client";

import { useMemo, useState } from "react";

import { createClassFromTemplateAction } from "@/lib/actions/classes";
import {
  generateSchedulePreview,
  type DeadlineRuleType,
  type ScheduleType,
  type TemplateSessionInput,
} from "@/lib/utils/schedule";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

type TemplateOption = {
  id: string;
  name: string;
  sessions: TemplateSessionInput[];
};

type TeacherOption = {
  id: string;
  full_name: string;
};

type StudentOption = {
  id: string;
  full_name: string;
  student_code: string;
  is_active: boolean;
};

export function CreateClassForm({
  templates,
  teachers,
  students,
}: {
  templates: TemplateOption[];
  teachers: TeacherOption[];
  students: StudentOption[];
}) {
  const [className, setClassName] = useState("");
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [teacherId, setTeacherId] = useState(teachers[0]?.id ?? "");
  const [startDate, setStartDate] = useState("");
  const [scheduleType, setScheduleType] = useState<ScheduleType>("246");
  const [deadlineRuleType, setDeadlineRuleType] = useState<DeadlineRuleType>("after_session_days");
  const [deadlineDaysAfter, setDeadlineDaysAfter] = useState("2");
  const [deadlineFixedTime, setDeadlineFixedTime] = useState("22:00");
  const [studentKeyword, setStudentKeyword] = useState("");
  const [selectedStudents, setSelectedStudents] = useState<Record<string, boolean>>({});

  const selectedTemplate = useMemo(() => templates.find((item) => item.id === templateId) ?? null, [templates, templateId]);

  const filteredStudents = useMemo(() => {
    const lower = studentKeyword.trim().toLowerCase();
    return students.filter((student) => {
      if (!student.is_active) {
        return false;
      }
      if (!lower) {
        return true;
      }
      return student.full_name.toLowerCase().includes(lower) || student.student_code.toLowerCase().includes(lower);
    });
  }, [students, studentKeyword]);

  const selectedStudentIds = useMemo(
    () => Object.entries(selectedStudents).filter(([, checked]) => checked).map(([id]) => id),
    [selectedStudents],
  );

  const preview = useMemo(() => {
    if (!selectedTemplate || !startDate) {
      return null;
    }

    try {
      return generateSchedulePreview({
        startDate,
        scheduleType,
        deadlineRuleType,
        deadlineDaysAfter: Number(deadlineDaysAfter || 0),
        deadlineFixedTime,
        templateSessions: selectedTemplate.sessions,
      });
    } catch {
      return null;
    }
  }, [selectedTemplate, startDate, scheduleType, deadlineRuleType, deadlineDaysAfter, deadlineFixedTime]);

  return (
    <div className="space-y-4">
      <form action={createClassFromTemplateAction} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Create Class From Template</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="class_name">Class name</Label>
              <Input id="class_name" name="class_name" value={className} onChange={(event) => setClassName(event.target.value)} required />
            </div>

            <div className="space-y-1">
              <Label htmlFor="template_id">Template</Label>
              <Select id="template_id" name="template_id" value={templateId} onChange={(event) => setTemplateId(event.target.value)} required>
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="teacher_id">Teacher</Label>
              <Select id="teacher_id" name="teacher_id" value={teacherId} onChange={(event) => setTeacherId(event.target.value)} required>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.full_name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="start_date">Start date</Label>
              <Input id="start_date" name="start_date" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
            </div>

            <div className="space-y-1">
              <Label htmlFor="schedule_type">Schedule type</Label>
              <Select id="schedule_type" name="schedule_type" value={scheduleType} onChange={(event) => setScheduleType(event.target.value as ScheduleType)}>
                <option value="246">246</option>
                <option value="357">357</option>
                <option value="35">35</option>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="deadline_rule_type">Deadline rule</Label>
              <Select
                id="deadline_rule_type"
                name="deadline_rule_type"
                value={deadlineRuleType}
                onChange={(event) => setDeadlineRuleType(event.target.value as DeadlineRuleType)}
              >
                <option value="after_session_days">after_session_days</option>
                <option value="same_day_fixed_time">same_day_fixed_time</option>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="deadline_days_after">deadline_days_after</Label>
              <Input
                id="deadline_days_after"
                name="deadline_days_after"
                type="number"
                min={0}
                value={deadlineDaysAfter}
                onChange={(event) => setDeadlineDaysAfter(event.target.value)}
                disabled={deadlineRuleType !== "after_session_days"}
                required={deadlineRuleType === "after_session_days"}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="deadline_fixed_time">deadline_fixed_time</Label>
              <Input
                id="deadline_fixed_time"
                name="deadline_fixed_time"
                type="time"
                value={deadlineFixedTime}
                onChange={(event) => setDeadlineFixedTime(event.target.value)}
                disabled={deadlineRuleType !== "same_day_fixed_time"}
                required={deadlineRuleType === "same_day_fixed_time"}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Student picker (multi-select)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              placeholder="Search student by name/code"
              value={studentKeyword}
              onChange={(event) => setStudentKeyword(event.target.value)}
            />

            <div className="max-h-56 space-y-2 overflow-auto rounded-lg border border-slate-200 p-2">
              {filteredStudents.map((student) => (
                <label key={student.id} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-slate-50">
                  <Checkbox
                    checked={Boolean(selectedStudents[student.id])}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setSelectedStudents((prev) => ({ ...prev, [student.id]: checked }));
                    }}
                  />
                  <span className="text-sm">
                    {student.full_name} <span className="font-mono text-xs text-slate-500">({student.student_code})</span>
                  </span>
                </label>
              ))}

              {filteredStudents.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500">No students found.</p>
              ) : null}
            </div>

            <p className="text-sm text-slate-600">Selected students: {selectedStudentIds.length}</p>

            {selectedStudentIds.map((id) => (
              <input key={id} type="hidden" name="student_ids" value={id} readOnly />
            ))}
          </CardContent>
        </Card>

        <Button type="submit" disabled={!preview || selectedStudentIds.length === 0}>
          Create class and generate sessions
        </Button>
      </form>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Schedule preview</CardTitle>
        </CardHeader>
        <CardContent>
          {!preview ? (
            <p className="text-sm text-slate-500">Select template + start date to preview schedule.</p>
          ) : (
            <div className="space-y-2 text-sm">
              <p>
                Adjusted start date: <strong>{preview.adjustedStartDate}</strong>
              </p>
              <div className="space-y-1">
                {preview.sessions.map((session) => (
                  <div key={session.templateSessionId} className="rounded-md border border-slate-200 p-2">
                    <p className="font-medium">
                      Session {session.sessionNo}: {session.title}
                    </p>
                    <p>Class date: {session.classDate}</p>
                    <p>Deadline: {new Date(session.deadlineAt).toLocaleString()}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
