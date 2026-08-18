import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { CustomerForm } from "../../customer-form";
import { updateCustomerAction } from "../../actions";

export default async function EditCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("SALES_STOCK", "WRITE");
  const { id } = await params;

  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) {
    notFound();
  }

  const boundAction = updateCustomerAction.bind(null, id);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">Edit Customer</h1>
      <CustomerForm action={boundAction} defaults={customer} submitLabel="Save changes" />
    </div>
  );
}
