import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import {
    ArrowRight,
    BookOpenText,
    Brain,
    BriefcaseBusiness,
    HeartPulse,
    Presentation,
} from "lucide-react";
import { Button } from "@src/components/ui/button";

const categories = [
    { name: "Classroom", icon: Presentation },
    { name: "Work Meeting", icon: BriefcaseBusiness },
    { name: "Brainstorming", icon: Brain },
    { name: "Day-to-Day", icon: HeartPulse },
];

export default async function LandingPage() {
    if ((await auth()).userId) redirect("/dashboard");
    return (
        <main className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5">
            <nav className="flex h-16 items-center gap-2 font-semibold">
                <BookOpenText className="size-5" /> Manan
            </nav>
            <section className="flex flex-1 flex-col justify-center py-16 md:py-24">
                <p className="mb-4 text-sm font-medium text-primary">
                    A calmer way to keep what matters
                </p>
                <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl md:text-6xl">
                    Make every conversation useful.
                </h1>
                <p className="mt-6 max-w-xl text-lg leading-8 text-muted-foreground">
                    Turn lectures, meetings, ideas and everyday conversations into notes
                    you can return to.
                </p>
                <div className="mt-8">
                    <Link
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                        href="/sign-up"
                    >
                        Get started <ArrowRight className="size-4" />
                    </Link>
                </div>
                <div className="mt-20 grid max-w-3xl grid-cols-2 gap-5 border-t pt-6 sm:grid-cols-4">
                    {categories.map(({ name, icon: Icon }) => (
                        <div
                            key={name}
                            className="flex items-center gap-2 text-sm text-muted-foreground"
                        >
                            <Icon className="size-4" />
                            {name}
                        </div>
                    ))}
                </div>
            </section>
            <footer className="border-t py-5 text-xs text-muted-foreground">
                Your conversations, organized around what you need.
            </footer>
        </main>
    );
}
