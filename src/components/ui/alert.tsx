import type { HTMLAttributes } from "react";
import { cn } from "@src/lib/utils";
export function Alert({ className, ...props }: HTMLAttributes<HTMLDivElement>) { return <div role="status" className={cn("relative w-full rounded-lg border bg-card p-4 text-card-foreground", className)} {...props}/>; }
