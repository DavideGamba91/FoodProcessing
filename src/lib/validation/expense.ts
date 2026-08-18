import { z } from "zod";
import { parseMoneyInput } from "@/lib/format/money";
import { parseIsoDateStrict } from "@/lib/format/date";

/**
 * RF-19: a general expense requires description + amount + date + category;
 * a salary requires employee name + amount + monthly period (+ date +
 * category, per the resolved reading below).
 *
 * SDD ambiguity, resolved: section 1's data model marks `date` and
 * `categoria_id` mandatory for every expense, while RF-19's acceptance
 * criterion says a salary requires "only" employee name, amount and period.
 * The data model wins here — both fields stay mandatory for every expense
 * type, and a salary defaults to the "Salaries" category so the UI never
 * has to ask for one. This is documented in the plan, not a silent guess.
 *
 * `periodRef` ("periodo_riferimento") is stored as "yyyy-mm" (the wire
 * value of <input type="month">) and displayed as "mm/yyyy", consistent
 * with the dd/mm/yyyy convention used everywhere else.
 */
const periodRefSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}$/, "Enter a valid month and year")
  .refine((v) => {
    const month = Number(v.slice(5, 7));
    return month >= 1 && month <= 12;
  }, "Enter a valid month and year");

const dateField = z.string().trim().refine((v) => parseIsoDateStrict(v) !== null, "Enter a valid calendar date");
const amountField = z.string().trim().refine((v) => {
  const minor = parseMoneyInput(v);
  return minor !== null && minor > 0;
}, "Amount must be a positive number with at most 2 decimal places");

const generalExpenseSchema = z.object({
  type: z.literal("GENERAL"),
  date: dateField,
  // A general expense always needs an explicit category (RF-20).
  categoryId: z.string().trim().min(1, "Category is required"),
  amount: amountField,
  description: z.string().trim().min(1, "Description is required"),
});

const salaryExpenseSchema = z.object({
  type: z.literal("SALARY"),
  date: dateField,
  // Omitted or blank defaults to the "Salaries" category in createExpense()
  // — a salary line never has to ask the Financial Manager to pick one.
  categoryId: z.string().trim().optional(),
  amount: amountField,
  employeeName: z.string().trim().min(1, "Employee name is required"),
  periodRef: periodRefSchema,
});

export const expenseSchema = z.discriminatedUnion("type", [
  generalExpenseSchema,
  salaryExpenseSchema,
]);

export type ExpenseInput = z.infer<typeof expenseSchema>;

/** "mm/yyyy" — the display form of the "yyyy-mm" wire value. */
export function formatPeriodRef(periodRef: string): string {
  const [year, month] = periodRef.split("-");
  return `${month}/${year}`;
}
