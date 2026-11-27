import type { HTMLAttributes } from "react";
import { cn } from "@src/lib/utils";

export function Card(props: HTMLAttributes<HTMLDivElement>) { return <div {...props} className={cn("rounded-xl border bg-card text-card-foreground", props.className)} />; }
export function CardHeader(props: HTMLAttributes<HTMLDivElement>) { return <div {...props} className={cn("space-y-1.5 p-5", props.className)} />; }
export function CardTitle(props: HTMLAttributes<HTMLHeadingElement>) { return <h2 {...props} className={cn("text-base font-semibold tracking-tight", props.className)} />; }
export function CardContent(props: HTMLAttributes<HTMLDivElement>) { return <div {...props} className={cn("p-5 pt-0", props.className)} />; }
