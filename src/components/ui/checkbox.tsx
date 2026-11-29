"use client";
import type { InputHTMLAttributes } from "react";
import { cn } from "@src/lib/utils";
/** Native checkbox with the app's shadcn-style focus and checked treatment. */
export function Checkbox({ className, type: _type, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input type="checkbox" className={cn("size-4 shrink-0 cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50", className)} {...props}/>;
}
