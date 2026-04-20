import { AppShell } from "@/components/layout/app-shell";
import { logoutAdminTeacherAction } from "@/lib/actions/auth";
import { requireRole } from "@/lib/auth/guards";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole("teacher");

  return (
    <AppShell role="teacher" title="Teacher Workspace" fullName={profile.full_name} onLogout={logoutAdminTeacherAction}>
      {children}
    </AppShell>
  );
}
