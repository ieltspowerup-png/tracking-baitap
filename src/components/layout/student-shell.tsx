import { Button } from "@/components/ui/button";

interface StudentShellProps {
  title: string;
  subtitle?: string;
  onLogout?: (formData: FormData) => void | Promise<void>;
  children: React.ReactNode;
}

export function StudentShell({ title, subtitle, onLogout, children }: StudentShellProps) {
  return (
    <div className="min-h-screen bg-[#F7F7F7]">
      <div className="mx-auto w-full max-w-md px-4 py-4 sm:py-6">
        <header className="mb-4 rounded-2xl border border-white/60 bg-white/90 p-4 shadow-[0_8px_20px_rgba(15,35,67,0.05)] backdrop-blur-[2px]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-slate-500">Student Portal</p>
              <h1 className="mt-1 text-xl font-semibold text-[#0F2343]">{title}</h1>
              {subtitle ? <p className="mt-1 text-sm text-slate-600">{subtitle}</p> : null}
            </div>
            {onLogout ? (
              <form action={onLogout}>
                <Button type="submit" size="sm" variant="outline">
                  Logout
                </Button>
              </form>
            ) : null}
          </div>
        </header>
        <main className="space-y-3 pb-24">{children}</main>
      </div>
    </div>
  );
}
