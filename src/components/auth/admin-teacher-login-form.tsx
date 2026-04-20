import { loginAdminTeacherAction } from "@/lib/actions/auth";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AdminTeacherLoginForm({ error }: { error?: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Admin / Teacher Login</CardTitle>
        <CardDescription>Login with Supabase email and password.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <form action={loginAdminTeacherAction} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" placeholder="you@example.com" required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" placeholder="••••••••" required />
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <Button className="w-full" type="submit">
            Sign In
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
