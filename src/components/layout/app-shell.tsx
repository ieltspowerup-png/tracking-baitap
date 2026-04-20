import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface AppShellProps {
  role: "admin" | "teacher";
  title: string;
  fullName: string;
  onLogout: (formData: FormData) => void | Promise<void>;
  children: React.ReactNode;
}

const navByRole: Record<"admin" | "teacher", { href: string; label: string }[]> = {
  admin: [
    { href: "/admin/dashboard", label: "Dashboard" },
    { href: "/admin/classes", label: "Classes" },
    { href: "/admin/templates", label: "Templates" },
    { href: "/admin/classes/new", label: "Create Class" },
    { href: "/admin/students", label: "Members" },
  ],
  teacher: [{ href: "/teacher/classes", label: "My Classes" }],
};

export function AppShell({ role, title, fullName, onLogout, children }: AppShellProps) {
  return (
    <div className="min-h-screen bg-[#F7F7F7]">
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4 lg:px-6">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">Homework Tracker</p>
            <h1 className="text-xl font-semibold text-[#0F2343]">{title}</h1>
          </div>
          <div className="flex items-center gap-2">
            <Badge className="border border-slate-200 bg-slate-100 text-slate-700">{role}</Badge>
            <span className="hidden text-sm text-slate-600 md:inline">{fullName}</span>
            <form action={onLogout}>
              <Button size="sm" variant="outline" type="submit">
                Logout
              </Button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl gap-4 px-4 py-6 lg:grid-cols-[240px_1fr] lg:px-6">
        <aside className="rounded-2xl border border-white/60 bg-white/90 p-3 shadow-[0_10px_25px_rgba(15,35,67,0.05)] backdrop-blur-[2px]">
          <nav className="space-y-1">
            {navByRole[role].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="block rounded-xl px-3 py-2 text-sm font-medium text-[#0F2343] transition hover:bg-[#fff2ec] hover:text-[#FF4600]"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>

        <main className="space-y-4 rounded-2xl border border-white/60 bg-white/90 p-4 shadow-[0_10px_25px_rgba(15,35,67,0.05)] backdrop-blur-[2px] lg:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
