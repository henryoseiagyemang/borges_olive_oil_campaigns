"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatNumber } from "@/lib/format";

/**
 * Single-series charts (one measure each, one axis). Colours come from the
 * design tokens: --chart-1 (Borges red) for votes, --chart-2 (olive) for
 * entries/participation. They never share a chart, so identity never depends
 * on telling red from green. Every chart has a hover tooltip and a data table.
 */
const AXIS = { stroke: "var(--muted-foreground)", fontSize: 12, tickLine: false, axisLine: false } as const;

function ChartTooltip({ active, payload, label, unit }: TooltipContentProps<number, string> & { unit: string }) {
  if (!active || !payload?.length) return null;
  const value = Number(payload[0].value ?? 0);
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold tabular">
        {formatNumber(value)} {unit}
        {value === 1 ? "" : "s"}
      </p>
    </div>
  );
}

function DataTable({ rows, label, unit }: { rows: { name: string; value: number }[]; label: string; unit: string }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">View data</summary>
      <table className="mt-2 w-full text-left">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className="py-1 font-medium">{label}</th>
            <th className="py-1 text-right font-medium">{unit}s</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-t">
              <td className="py-1">{r.name}</td>
              <td className="py-1 text-right tabular">{formatNumber(r.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export function TrendChart({
  title,
  description,
  data,
  dataKey,
  unit,
  color,
}: {
  title: string;
  description?: string;
  data: { day: string }[];
  dataKey: string;
  unit: string;
  color: "var(--chart-1)" | "var(--chart-2)";
}) {
  const rows = data.map((d) => ({
    name: new Date(d.day + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
    value: Number((d as Record<string, unknown>)[dataKey] ?? 0),
  }));
  const total = rows.reduce((a, r) => a + r.value, 0);
  const id = `fill-${dataKey}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-baseline justify-between gap-2">
          <span>{title}</span>
          <span className="font-display text-2xl tabular">{formatNumber(total)}</span>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        <div className="h-48" role="img" aria-label={`${title}: ${formatNumber(total)} in total`}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: -16 }}>
              <defs>
                <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.25} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
              <XAxis dataKey="name" {...AXIS} interval="preserveStartEnd" minTickGap={24} />
              <YAxis {...AXIS} allowDecimals={false} width={44} />
              <Tooltip
                cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
                content={(props) => <ChartTooltip {...(props as TooltipContentProps<number, string>)} unit={unit} />}
              />
              <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${id})`} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <DataTable rows={rows.filter((r) => r.value > 0)} label="Day" unit={unit} />
      </CardContent>
    </Card>
  );
}

export function BarsChart({
  title,
  description,
  rows,
  unit,
  color,
  layout = "vertical-bars",
  categoryLabel,
}: {
  title: string;
  description?: string;
  rows: { name: string; value: number }[];
  unit: string;
  color: "var(--chart-1)" | "var(--chart-2)";
  layout?: "vertical-bars" | "horizontal-bars";
  categoryLabel: string;
}) {
  const horizontal = layout === "horizontal-bars";
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No data yet.</p>
        ) : (
          <div className={horizontal ? "" : "h-56"} style={horizontal ? { height: Math.max(160, rows.length * 34) } : undefined}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rows}
                layout={horizontal ? "vertical" : "horizontal"}
                margin={{ top: 4, right: horizontal ? 24 : 4, bottom: 0, left: horizontal ? 8 : -16 }}
                barCategoryGap={horizontal ? 6 : "20%"}
              >
                <CartesianGrid horizontal={!horizontal} vertical={horizontal} stroke="var(--border)" />
                {horizontal ? (
                  <>
                    <XAxis type="number" {...AXIS} allowDecimals={false} />
                    <YAxis type="category" dataKey="name" {...AXIS} width={130} tick={{ fill: "var(--foreground)", fontSize: 12 }} />
                  </>
                ) : (
                  <>
                    <XAxis dataKey="name" {...AXIS} />
                    <YAxis {...AXIS} allowDecimals={false} width={44} />
                  </>
                )}
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                  content={(props) => <ChartTooltip {...(props as TooltipContentProps<number, string>)} unit={unit} />}
                />
                <Bar dataKey="value" fill={color} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={horizontal ? 22 : 48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <DataTable rows={rows} label={categoryLabel} unit={unit} />
      </CardContent>
    </Card>
  );
}
