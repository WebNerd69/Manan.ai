"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ClientGraph } from "@src/types/structuredOutputs";

export function GraphChart({ value }: { value: ClientGraph }) {
  return <section aria-label="Lecture graph" className="max-w-3xl">
    {value.equation && <p className="mb-3 rounded-md bg-muted px-3 py-2 font-mono text-sm">{value.equation}</p>}
    <div className="h-72 w-full rounded-lg border p-3 sm:h-96">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={value.points} margin={{ top: 12, right: 16, bottom: 18, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis type="number" dataKey="x" name={value.xAxisLabel ?? "x"} label={{ value: value.xAxisLabel, position: "insideBottom", offset: -10 }} />
          <YAxis type="number" dataKey="y" name={value.yAxisLabel ?? "y"} label={{ value: value.yAxisLabel, angle: -90, position: "insideLeft" }} />
          <Tooltip formatter={(value) => typeof value === "number" ? Number(value.toPrecision(5)) : value} />
          <Line type="monotone" dataKey="y" stroke="var(--color-primary)" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
    <p className="mt-2 text-xs text-muted-foreground">Chart values come from the structured agent output. Check them against the transcript before relying on them.</p>
  </section>;
}
