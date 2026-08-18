"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAction } from "@/lib/auth/guard";
import { customerSchema, createCustomer, updateCustomer, deleteCustomer } from "@/server/customers";
import { fieldErrorsFromZod } from "@/lib/errors";
import type { CustomerFormState } from "./customer-form";

function readCustomerFormData(formData: FormData) {
  return {
    name: formData.get("name"),
    address: formData.get("address"),
    contactName: formData.get("contactName"),
    contactEmail: formData.get("contactEmail"),
    contactPhone: formData.get("contactPhone"),
  };
}

export async function createCustomerAction(
  _prev: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  await requireAction("SALES_STOCK", "CREATE");

  const parsed = customerSchema.safeParse(readCustomerFormData(formData));
  if (!parsed.success) {
    return { status: "error", ...fieldErrorsFromZod(parsed.error) };
  }

  await createCustomer(parsed.data);
  revalidatePath("/customers");
  redirect("/customers");
}

export async function updateCustomerAction(
  customerId: string,
  _prev: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  await requireAction("SALES_STOCK", "UPDATE");

  const parsed = customerSchema.safeParse(readCustomerFormData(formData));
  if (!parsed.success) {
    return { status: "error", ...fieldErrorsFromZod(parsed.error) };
  }

  const result = await updateCustomer(customerId, parsed.data);
  if (result.status === "error") {
    return { status: "error", formErrors: [result.message], fieldErrors: {} };
  }

  revalidatePath("/customers");
  redirect("/customers");
}

export type DeleteCustomerState = { status: "idle" } | { status: "error"; message: string };

/** Requested extension beyond the SDD: a customer with no sales history may be deleted. */
export async function deleteCustomerAction(customerId: string): Promise<DeleteCustomerState> {
  const user = await requireAction("SALES_STOCK", "DELETE");

  const result = await deleteCustomer(user, customerId);
  if (result.status === "error") {
    return { status: "error", message: result.message };
  }

  revalidatePath("/customers");
  return { status: "idle" };
}
