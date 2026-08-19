import { getCurrentUser } from "@/lib/auth/guard";
import { redirect } from "next/navigation";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center text-center">
        {/*
         * The full seal — the one place in the app that carries the real
         * brand mark rather than the compact text lockup used everywhere
         * else (sidebar, header). It already sets "Balaka's Best" and
         * "Produced in Balaka · Malawi" in its own engraving, so no text
         * lockup repeats it here; "Sign in to continue." is the only copy
         * this screen still needs to be legible on its own.
         */}
        {/* eslint-disable-next-line @next/next/no-img-element -- static
            30KB vector, rendered once on this page; next/image's runtime
            optimizer buys nothing for an SVG it serves unoptimized anyway,
            and this app avoids extra machinery where a plain tag does the
            same job (see the no-webfont note in app/layout.tsx). */}
        <img
          src="/balaka-best-seal.svg"
          alt="Balaka's Best — Produced in Balaka, Malawi"
          width={112}
          height={99}
          className="h-[99px] w-28"
        />
        <p className="mt-4 text-sm text-muted">Sign in to continue.</p>
      </div>
      <LoginForm />
    </div>
  );
}
