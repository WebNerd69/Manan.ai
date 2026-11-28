"use client";
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group";
import { cn } from "@src/lib/utils";
export const ToggleGroup = ToggleGroupPrimitive.Root;
export function ToggleGroupItem({ className, ...props }: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) { return <ToggleGroupPrimitive.Item className={cn("inline-flex min-h-10 items-center justify-center rounded-md px-3 text-sm font-medium transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 data-[state=on]:bg-accent data-[state=on]:text-accent-foreground", className)} {...props}/>; }
