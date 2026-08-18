import { z } from "zod";

/**
 * RF-13: a B2B customer is rejected in 100% of cases if the name is empty
 * or the contact email does not match a standard email format. Shared
 * between the customers API route and (later) the New Sale customer-create
 * flow, so the rule has exactly one definition.
 */
export const customerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required"),
  address: z.string().trim().min(1, "Address is required"),
  contactName: z.string().trim().min(1, "Contact name is required"),
  contactEmail: z.string().trim().email("Contact email must be a valid email address"),
  contactPhone: z.string().trim().min(1, "Contact phone is required"),
});

export type CustomerInput = z.infer<typeof customerSchema>;
