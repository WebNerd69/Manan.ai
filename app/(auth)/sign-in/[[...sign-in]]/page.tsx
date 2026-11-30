import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";
import { isConfigured } from "@/app/config/features.config";

export default function SignInPage() {
  if (!isConfigured("clerk")) return <main className="grid min-h-dvh place-items-center p-6"><section className="max-w-md rounded-2xl border bg-card p-8 text-center"><h1 className="text-xl font-semibold">Authentication key not set</h1><p className="mt-2 text-sm text-muted-foreground">Add Clerk credentials to enable sign-in.</p></section></main>;
  return (
    <main className="grid min-h-dvh place-items-center bg-muted/40 px-3 py-6 sm:p-6">
      <div className="w-full max-w-md">
        <Suspense>
          <SignIn
            fallbackRedirectUrl="/dashboard"
            withSignUp
            appearance={{ elements: { rootBox: "w-full", cardBox: "w-full" } }}
          />
        </Suspense>
      </div>
    </main>
  );
}
