import {
  getCurrentMonthBounds,
  normalizeExpenseDate,
  toDateKey,
} from "@/lib/expense-dates";
import { expense } from "@/server/db/schemas/expense";
import { expenseSubcategory } from "@/server/db/schemas/expense-subcategory";
import { eq } from "drizzle-orm";
import z from "zod";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const timeZoneInput = z.object({
  timeZone: z.string().min(1),
});

export const expenseRouter = createTRPCRouter({
  create: protectedProcedure
    .input(
      z.object({
        amount: z.number(),
        date: z.date(),
        expenseSubcategoryId: z.number(),
        timeZone: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const normalizedDate = normalizeExpenseDate(input.date, input.timeZone);

      return await ctx.db
        .insert(expense)
        .values({
          userId: ctx.session.user.id,
          amount: input.amount,
          date: normalizedDate,
          expenseSubcategoryId: input.expenseSubcategoryId,
        })
        .returning();
    }),
  getTotalMonthlyExpenses: protectedProcedure
    .input(timeZoneInput)
    .query(async ({ ctx, input }) => {
      const { firstDayKey, todayKey } = getCurrentMonthBounds(input.timeZone);
      const monthlyExpenses = await ctx.db
        .select({
          amount: expense.amount,
          date: expense.date,
        })
        .from(expense)
        .where(eq(expense.userId, ctx.session.user.id));

      return monthlyExpenses
        .filter((entry) => {
          const dayKey = toDateKey(entry.date, input.timeZone);
          return dayKey >= firstDayKey && dayKey <= todayKey;
        })
        .reduce((sum, entry) => sum + entry.amount, 0);
    }),
  getMonthlyExpensesByDayAndSubcategory: protectedProcedure
    .input(timeZoneInput)
    .query(async ({ ctx, input }) => {
      const { firstDayKey, todayKey } = getCurrentMonthBounds(input.timeZone);

      const allExpenses = await ctx.db
        .select({
          date: expense.date,
          amount: expense.amount,
          subcategoryColor: expenseSubcategory.color,
          subcategoryName: expenseSubcategory.name,
        })
        .from(expense)
        .innerJoin(
          expenseSubcategory,
          eq(expense.expenseSubcategoryId, expenseSubcategory.id),
        )
        .where(eq(expense.userId, ctx.session.user.id));

      const monthlyExpenses = allExpenses.filter((expenseEntry) => {
        const dayKey = toDateKey(expenseEntry.date, input.timeZone);
        return dayKey >= firstDayKey && dayKey <= todayKey;
      });

      const expensesGroupedByDay = new Map<
        string,
        {
          entries: Map<string, { amount: number; color: string }>;
        }
      >();

      for (const expenseEntry of monthlyExpenses) {
        const dayKey = toDateKey(expenseEntry.date, input.timeZone);
        let dayEntry = expensesGroupedByDay.get(dayKey);
        if (!dayEntry) {
          dayEntry = {
            entries: new Map(),
          };
          expensesGroupedByDay.set(dayKey, dayEntry);
        }

        const currentTotal = dayEntry.entries.get(
          expenseEntry.subcategoryName,
        ) ?? { amount: 0, color: "" };

        dayEntry.entries.set(expenseEntry.subcategoryName, {
          amount: currentTotal.amount + expenseEntry.amount,
          color: expenseEntry.subcategoryColor,
        });
      }

      return Array.from(expensesGroupedByDay.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([dateKey, entry]) => ({
          dateKey,
          entries: Array.from(entry.entries.entries()).map(
            ([name, { amount, color }]) => ({
              name,
              amount,
              color,
            }),
          ),
        }));
    }),
});
