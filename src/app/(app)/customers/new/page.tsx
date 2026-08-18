import { requirePermission } from "@/lib/auth/guard";
import { CustomerForm } from "../customer-form";
import { createCustomerAction } from "../actions";

export default async function NewCustomerPage() {
  await requirePermission("SALES_STOCK", "WRITE");

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">New Customer</h1>
      <CustomerForm action={createCustomerAction} submitLabel="Create customer" />
    </div>
  );
}
