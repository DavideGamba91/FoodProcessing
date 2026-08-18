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
        {/*
         * The name reads as one mark on two lines: "Balaka's Best" carries the
         * weight, "Food Processing" sits under it as a spaced descriptor.
         */}
        <h1 className="mt-4 text-2xl leading-tight font-semibold tracking-tight">
          Balaka&rsquo;s Best
        </h1>
        <div className="mt-2 flex items-center gap-2">
          <span className="h-px w-5 bg-brand-green" aria-hidden="true" />
          <span className="text-xs font-medium tracking-[0.16em] text-muted uppercase">
            Food Processing
          </span>
        </div>
        <p className="mt-4 text-sm text-muted">Sign in to continue.</p>
      </div>
      <LoginForm />
    </div>
  );
}
