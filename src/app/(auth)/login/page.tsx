import Link from "next/link";

import { AdminTeacherLoginForm } from "@/components/auth/admin-teacher-login-form";
import { redirectIfAuthenticated } from "@/lib/auth/guards";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await redirectIfAuthenticated();
  const params = await searchParams;

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md space-y-3">
        <AdminTeacherLoginForm error={params.error} />
        <p className="text-center text-sm text-slate-600">
          Student?{" "}
          <Link className="font-medium text-slate-900" href="/student/login">
            Go to student portal
          </Link>
        </p>
      </div>
    </div>
  );
}
