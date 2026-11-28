"use client";
import { ResponsiveContainer, Tooltip } from "recharts";
import { cn } from "@src/lib/utils";
export function ChartContainer({ className, children, ...props }: React.ComponentProps<typeof ResponsiveContainer> & { config?: Record<string, { label?: string; color?: string }> }) { return <div className={cn("h-80 w-full text-xs", className)}><ResponsiveContainer width="100%" height="100%" {...props}>{children}</ResponsiveContainer></div>; }
export const ChartTooltip = Tooltip;
export function ChartTooltipContent({ active, payload, label }: { active?: boolean; payload?: Array<{ name?: string; value?: string | number; color?: string }>; label?: string | number }) { if (!active || !payload?.length) return null; return <div className="rounded-md border bg-background p-2 shadow-md"><p className="mb-1 font-medium">{label}</p>{payload.map((item, index) => <p key={`${item.name}-${index}`} className="text-muted-foreground"><span className="mr-2 inline-block size-2 rounded-full" style={{ backgroundColor: item.color }}/>{item.name}: {item.value}</p>)}</div>; }
