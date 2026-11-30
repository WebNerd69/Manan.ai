import Link from "next/link";
import { redirect } from "next/navigation";
import { ThemeToggle } from "@src/components/marketing/ThemeToggle";
import { ForestBackground } from "@src/components/marketing/ForestBackground";
import { auth } from "@clerk/nextjs/server";
import { isConfigured } from "@/app/config/features.config";
import { SetupBanner } from "@src/components/feedback/SetupBanner";
import { featureStatus } from "@/app/config/features.config";

const categories = ["Classroom", "Work Meeting", "Brainstorming", "Day-to-Day"];

export default async function LandingPage() {
  if (isConfigured("clerk") && (await auth()).userId) redirect("/dashboard");

  return (
    <main className="forest-page relative min-h-dvh overflow-hidden bg-background text-foreground transition-colors duration-300">
      <ForestBackground />
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-5 sm:px-10">
        <Link href="/" className="text-sm font-semibold tracking-wide">Manan AI</Link>
        <ThemeToggle />
      </header>
      <section data-testid="landing-hero" className="forest-content relative z-10 mx-auto flex min-h-[calc(100dvh-88px)] max-w-5xl flex-col items-center justify-center px-6 pb-36 text-center sm:px-10 sm:pb-40">
        <h1 className="sr-only">Manan AI</h1>
        <h5 className="text-xs font-medium lowercase tracking-[.18em] text-muted-foreground sm:text-sm">a calmer way to keep what matters</h5>
        <h1 className="forest-headline mt-6 max-w-4xl font-serif text-5xl leading-[1.04] tracking-[-.045em] sm:text-6xl md:text-7xl lg:text-8xl">Make every conversation useful.</h1>
        <p className="mt-6 max-w-2xl text-sm font-normal leading-6 text-muted-foreground sm:text-base sm:leading-7">Turn lectures, meetings, ideas and everyday conversations into notes you can return to.</p>
        <p className="mt-3 max-w-xl text-xs leading-5 text-muted-foreground">Record a conversation, let focused AI agents organize it, then revisit the notes and actions.</p>
        <Link href="/sign-in" className="forest-cta mt-8 inline-flex h-12 items-center justify-center rounded-full px-7 text-sm font-medium transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Get started</Link>
        <ul aria-label="Conversation types" className="forest-categories absolute bottom-8 left-1/2 grid w-full max-w-3xl -translate-x-1/2 grid-cols-2 gap-x-6 gap-y-4 px-5 text-xs tracking-wide text-muted-foreground sm:bottom-10 sm:flex sm:items-center sm:justify-between sm:gap-8 sm:px-8 sm:text-sm">
          {categories.map((category) => <li key={category} className="text-center">{category}</li>)}
        </ul>
      </section>
      <div className="relative z-20 mx-auto max-w-5xl px-6 pb-6"><SetupBanner features={featureStatus()} /></div>
    </main>
  );
}
