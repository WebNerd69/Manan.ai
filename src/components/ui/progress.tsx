"use client";
import * as ProgressPrimitive from "@radix-ui/react-progress";
import { cn } from "@src/lib/utils";
export function Progress({ className, value = 0, ...props }: React.ComponentProps<typeof ProgressPrimitive.Root>) { const safe = Math.min(100, Math.max(0, value ?? 0)); return <ProgressPrimitive.Root className={cn("relative h-2 w-full overflow-hidden rounded-full bg-secondary", className)} value={safe} {...props}><ProgressPrimitive.Indicator className="h-full w-full flex-1 bg-primary transition-transform" style={{ transform: `translateX(-${100 - safe}%)` }}/></ProgressPrimitive.Root>; }
