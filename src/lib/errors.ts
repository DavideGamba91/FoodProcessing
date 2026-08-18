import type { z } from "zod";

/**
 * RF-12: every validation failure is reported at once, never just the
 * first. `ZodError.issues` already collects every schema-level problem in a
 * single pass (Zod does not abort on the first issue), so this module's
 * job is just shaping that into a stable, field-keyed structure that both
 * server actions and route handlers return, and adding business-rule
 * failures Zod cannot express (e.g. "no price list entry for this product")
 * to the same structure rather than a separate early-return path.
 */
export interface FieldErrors {
  formErrors: string[];
  fieldErrors: Record<string, string[]>;
}

export function fieldErrorsFromZod(error: z.ZodError): FieldErrors {
  const formErrors: string[] = [];
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    if (issue.path.length === 0) {
      formErrors.push(issue.message);
    } else {
      const key = issue.path.join(".");
      (fieldErrors[key] ??= []).push(issue.message);
    }
  }

  return { formErrors, fieldErrors };
}

export function addFieldError(target: FieldErrors, field: string, message: string): void {
  (target.fieldErrors[field] ??= []).push(message);
}

export function addFormError(target: FieldErrors, message: string): void {
  target.formErrors.push(message);
}

export function hasErrors(target: FieldErrors): boolean {
  return target.formErrors.length > 0 || Object.keys(target.fieldErrors).length > 0;
}

export function emptyFieldErrors(): FieldErrors {
  return { formErrors: [], fieldErrors: {} };
}
