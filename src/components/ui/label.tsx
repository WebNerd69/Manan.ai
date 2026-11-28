"use client";
import * as LabelPrimitive from "@radix-ui/react-label";
import { cn } from "@src/lib/utils";
export const Label = ({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) => <LabelPrimitive.Root className={cn("text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70", className)} {...props}/>;
