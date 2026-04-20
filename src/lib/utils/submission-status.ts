export type ComputedSubmissionStatus = "pending" | "late" | "submitted" | "reviewed" | "rejected";

export function hasSubmissionContent(
  submission: {
    text_answer?: string | null;
    link_url?: string | null;
    file_path?: string | null;
  } | null,
): boolean {
  if (!submission) {
    return false;
  }

  return (
    Boolean(submission.text_answer && submission.text_answer.trim().length > 0) ||
    Boolean(submission.link_url && submission.link_url.trim().length > 0) ||
    Boolean(submission.file_path)
  );
}

export function computeSubmissionStatus(params: {
  deadlineAt: string;
  submission:
    | {
        status?: string | null;
        text_answer?: string | null;
        link_url?: string | null;
        file_path?: string | null;
      }
    | null;
  now?: Date;
}): ComputedSubmissionStatus {
  const now = params.now ?? new Date();
  const deadline = new Date(params.deadlineAt);
  const submission = params.submission;

  if (submission?.status === "reviewed") {
    return "reviewed";
  }

  if (submission?.status === "rejected") {
    return "rejected";
  }

  if (hasSubmissionContent(submission) || submission?.status === "submitted") {
    return "submitted";
  }

  if (now.getTime() > deadline.getTime()) {
    return "late";
  }

  return "pending";
}

export function isLateSubmission(params: {
  deadlineAt: string;
  submission:
    | {
        status?: string | null;
        submitted_at?: string | null;
      }
    | null;
}): boolean {
  const submission = params.submission;
  if (!submission) {
    return false;
  }

  if (submission.status !== "submitted" && submission.status !== "reviewed") {
    return false;
  }

  if (!submission.submitted_at) {
    return false;
  }

  return new Date(submission.submitted_at).getTime() > new Date(params.deadlineAt).getTime();
}
