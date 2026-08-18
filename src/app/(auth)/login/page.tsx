import { getCurrentUser } from "@/lib/auth/guard";
import { redirect } from "next/navigation";
import { SunMark } from "@/components/brand/sun-mark";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <SunMark />
        <h1 className="mt-3 text-xl font-semibold">FoodProcessing</h1>
        <p className="mt-1 text-sm text-muted">Sign in to continue.</p>
      </div>
      <LoginForm />
    </div>
  );
}
