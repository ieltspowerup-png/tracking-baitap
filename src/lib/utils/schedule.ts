import { addDays, format } from "date-fns";

export type ScheduleType = "246" | "357" | "35";
export type DeadlineRuleType = "after_session_days" | "same_day_fixed_time";

export type TemplateSessionInput = {
  id: string;
  session_no: number;
  title: string;
  homework_prompt: string | null;
};

export type GeneratedSession = {
  templateSessionId: string;
  sessionNo: number;
  title: string;
  homeworkPrompt: string | null;
  classDate: string;
  deadlineAt: string;
};

const scheduleDaysMap: Record<ScheduleType, number[]> = {
  "246": [1, 3, 5],
  "357": [2, 4, 6],
  "35": [2, 4],
};

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00`);
}

function toDateOnly(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

function nextValidClassDate(date: Date, scheduleType: ScheduleType): Date {
  const allowedDays = scheduleDaysMap[scheduleType];
  const current = new Date(date);
  while (!allowedDays.includes(current.getDay())) {
    current.setDate(current.getDate() + 1);
  }
  return current;
}

function buildDeadline(
  classDate: Date,
  deadlineRuleType: DeadlineRuleType,
  deadlineDaysAfter: number,
  deadlineFixedTime: string,
): string {
  if (deadlineRuleType === "after_session_days") {
    const due = addDays(classDate, Math.max(0, deadlineDaysAfter));
    due.setHours(23, 59, 0, 0);
    return due.toISOString();
  }

  const [hours, minutes] = deadlineFixedTime.split(":").map((item) => Number(item));
  const due = new Date(classDate);
  due.setHours(Number.isNaN(hours) ? 22 : hours, Number.isNaN(minutes) ? 0 : minutes, 0, 0);
  return due.toISOString();
}

export function generateSchedulePreview(params: {
  startDate: string;
  scheduleType: ScheduleType;
  deadlineRuleType: DeadlineRuleType;
  deadlineDaysAfter?: number;
  deadlineFixedTime?: string;
  templateSessions: TemplateSessionInput[];
}): {
  adjustedStartDate: string;
  sessions: GeneratedSession[];
} {
  const orderedSessions = [...params.templateSessions].sort((a, b) => a.session_no - b.session_no);
  const start = parseDateOnly(params.startDate);
  const firstDate = nextValidClassDate(start, params.scheduleType);

  const sessions: GeneratedSession[] = [];
  let cursor = new Date(firstDate);

  for (const templateSession of orderedSessions) {
    const classDate = nextValidClassDate(cursor, params.scheduleType);
    const deadlineAt = buildDeadline(
      classDate,
      params.deadlineRuleType,
      params.deadlineDaysAfter ?? 0,
      params.deadlineFixedTime ?? "22:00",
    );

    sessions.push({
      templateSessionId: templateSession.id,
      sessionNo: templateSession.session_no,
      title: templateSession.title,
      homeworkPrompt: templateSession.homework_prompt,
      classDate: toDateOnly(classDate),
      deadlineAt,
    });

    cursor = addDays(classDate, 1);
  }

  return {
    adjustedStartDate: toDateOnly(firstDate),
    sessions,
  };
}
