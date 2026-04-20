import { loginStudentAction } from "@/lib/actions/auth";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function StudentLoginForm({ error }: { error?: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Student Login</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <form action={loginStudentAction} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="studentCode">Student Code</Label>
            <Input id="studentCode" name="student_code" placeholder="STU001" required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pin">PIN</Label>
            <Input id="pin" name="pin" type="password" placeholder="****" required />
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <Button className="w-full" type="submit">
            Enter Portal
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
