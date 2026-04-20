import { redirectIfAuthenticated } from "@/lib/auth/guards";

export default async function HomePage() {
  await redirectIfAuthenticated();

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-4 text-center">
      <h1 className="text-3xl font-semibold text-slate-900">Homework Tracker MVP</h1>
      <p className="mt-2 text-slate-600">Please continue from /login or /student/login.</p>
    </div>
  );
}
