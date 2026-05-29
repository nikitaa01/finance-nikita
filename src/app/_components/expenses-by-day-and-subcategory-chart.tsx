"use client";

import { formatDateKeyLabel, getCurrentMonthBounds } from "@/lib/expense-dates";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { useIsMobile } from "@/app/_hooks/use-mobile";
import { useTRPC } from "@/trpc/react";

import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "./ui/chart";

const currencyFormatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 2,
});

const compactCurrencyFormatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const makeConfigKey = (label: string) => {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return base.length > 0 ? base : "subcategory";
};

const getClientTimeZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;

export const ExpensesByDayAndSubcategoryChart = () => {
  const trpc = useTRPC();
  const isMobile = useIsMobile();
  const timeZone = getClientTimeZone();
  const { data } = useSuspenseQuery(
    trpc.expense.getMonthlyExpensesByDayAndSubcategory.queryOptions({
      timeZone,
    }),
  );

  const { chartData, chartConfig } = (() => {
    const configEntries = new Map<string, { label: string; color: string }>();
    const nameToKey = new Map<string, string>();
    const usedKeys = new Set<string>();

    const getKeyForName = (name: string) => {
      const existing = nameToKey.get(name);
      if (existing) {
        return existing;
      }

      const baseKey = makeConfigKey(name);
      let candidate = baseKey;
      let suffix = 1;

      while (usedKeys.has(candidate)) {
        candidate = `${baseKey}-${suffix}`;
        suffix += 1;
      }

      usedKeys.add(candidate);
      nameToKey.set(name, candidate);

      return candidate;
    };

    const allSubcategories = new Map<string, string>();
    for (const day of data) {
      for (const subcategory of day.entries) {
        if (!allSubcategories.has(subcategory.name)) {
          allSubcategories.set(subcategory.name, subcategory.color);
        }
      }
    }

    const dataByDayKey = new Map<string, (typeof data)[0]>();
    for (const day of data) {
      dataByDayKey.set(day.dateKey, day);
    }

    const { year, month, daysInMonth } = getCurrentMonthBounds(timeZone);

    const allDaysData: Array<(typeof data)[0]> = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const existingDay = dataByDayKey.get(dateKey);

      if (existingDay) {
        allDaysData.push(existingDay);
      } else {
        allDaysData.push({
          dateKey,
          entries: Array.from(allSubcategories.entries()).map(
            ([name, color]) => ({
              name,
              amount: 0,
              color,
            }),
          ),
        });
      }
    }

    const dataset = allDaysData.map((day) => {
      const entry: Record<string, string | number> = {
        date: formatDateKeyLabel(day.dateKey),
        dateKey: day.dateKey,
      };

      for (const subcategory of day.entries) {
        const key = getKeyForName(subcategory.name);
        entry[key] = subcategory.amount;

        if (!configEntries.has(key)) {
          configEntries.set(key, {
            label: subcategory.name,
            color: subcategory.color,
          });
        }
      }

      return entry;
    });

    const config: ChartConfig = Object.fromEntries(
      Array.from(configEntries.entries()).map(([key, value]) => [
        key,
        {
          label: value.label,
          color: value.color,
        },
      ]),
    );

    return {
      chartData: dataset,
      chartConfig: config,
    };
  })();

  const categoryKeys = Object.keys(chartConfig);

  if (chartData.length === 0) {
    return (
      <div className="flex h-full min-h-[280px] items-center justify-center text-muted-foreground text-sm">
        There are no expenses registered this month.
      </div>
    );
  }

  const tooltipFormatter = (
    value: number | string | Array<number | string>,
    name: string | number,
  ) => {
    const rawValue = Array.isArray(value)
      ? Number(value[0] ?? 0)
      : Number(value ?? 0);

    const formattedValue = currencyFormatter.format(
      Number.isFinite(rawValue) ? rawValue : 0,
    );

    const color = chartConfig[makeConfigKey(String(name))]?.color ?? "";

    return (
      <div className="flex items-center gap-1.5 font-medium font-mono text-foreground">
        <div
          className="size-1.5 rounded-full"
          style={{ backgroundColor: color }}
        />
        {name}: {formattedValue}
      </div>
    );
  };

  return (
    <ChartContainer
      className="h-full min-h-[320px] w-full"
      config={chartConfig}
    >
      <BarChart
        data={chartData}
        margin={
          isMobile
            ? { top: 8, right: 8, left: 0, bottom: 8 }
            : { top: 8, right: 16, left: 8, bottom: 8 }
        }
      >
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          interval={isMobile ? "equidistantPreserveStart" : 0}
          tick={{ fontSize: isMobile ? 10 : 12 }}
        />
        <YAxis
          tickFormatter={(value: number) =>
            isMobile
              ? compactCurrencyFormatter.format(value)
              : currencyFormatter.format(value)
          }
          width={isMobile ? 55 : 80}
          tick={{ fontSize: isMobile ? 10 : 12 }}
        />
        <ChartTooltip
          content={<ChartTooltipContent formatter={tooltipFormatter} />}
        />
        <ChartLegend verticalAlign="top" content={<ChartLegendContent />} />
        {categoryKeys.map((key) => (
          <Bar
            key={key}
            dataKey={key}
            name={
              typeof chartConfig[key]?.label === "string"
                ? chartConfig[key]?.label
                : key
            }
            fill={`var(--color-${key})`}
            stackId="expenses"
            maxBarSize={isMobile ? 16 : 24}
            radius={[4, 4, 0, 0]}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
};
