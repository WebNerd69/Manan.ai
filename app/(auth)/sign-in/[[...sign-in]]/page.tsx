import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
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
