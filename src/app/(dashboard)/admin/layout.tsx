import { AppShell } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/guards";
import { logoutAdminTeacherAction } from "@/lib/actions/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole("admin");

  return (
    <AppShell role="admin" title="Admin Workspace" fullName={profile.full_name} onLogout={logoutAdminTeacherAction}>
      {children}
    </AppShell>
  );
}
