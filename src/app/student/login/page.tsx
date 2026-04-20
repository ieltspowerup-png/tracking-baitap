import { StudentLoginForm } from "@/components/auth/student-login-form";
import { StudentShell } from "@/components/layout/student-shell";
import { redirectIfAuthenticated } from "@/lib/auth/guards";

export default async function StudentLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await redirectIfAuthenticated();
  const params = await searchParams;

  return (
    <StudentShell title="Login" subtitle="student_code + pin">
      <StudentLoginForm error={params.error} />
    </StudentShell>
  );
}
