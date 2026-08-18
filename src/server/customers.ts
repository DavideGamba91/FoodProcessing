import "server-only";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { customerSchema, type CustomerInput } from "@/lib/validation/customer";
import type { CurrentUser } from "@/lib/auth/guard";

export { customerSchema, type CustomerInput };

export async function createCustomer(input: CustomerInput): Promise<{ customerId: string }> {
  const customer = await prisma.customer.create({ data: input });
  return { customerId: customer.id };
}

export async function updateCustomer(
  customerId: string,
  input: CustomerInput,
): Promise<{ status: "ok" } | { status: "error"; message: string }> {
  const existing = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!existing) {
    return { status: "error", message: "Customer not found" };
  }
  await prisma.customer.update({ where: { id: customerId }, data: input });
  return { status: "ok" };
}

export type DeleteCustomerResult = { status: "ok" } | { status: "error"; message: string };

/**
 * Requested extension beyond the SDD. A customer with any sales history
 * cannot be deleted — Sale.customerId is a Restrict FK by design, since a
 * past sale's customer reference must remain resolvable forever, the same
 * historicisation guarantee RF-03 gives sale line prices. This function
 * checks that up front and returns a clear reason rather than letting the
 * FK constraint surface as a raw database error.
 */
export async function deleteCustomer(user: CurrentUser, customerId: string): Promise<DeleteCustomerResult> {
  const existing = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!existing) {
    return { status: "error", message: "Customer not found" };
  }

  const salesCount = await prisma.sale.count({ where: { customerId } });
  if (salesCount > 0) {
    return {
      status: "error",
      message: `Cannot delete — ${salesCount} sale${salesCount === 1 ? "" : "s"} reference this customer.`,
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.customer.delete({ where: { id: customerId } });
    await writeAudit(tx, {
      userId: user.id,
      action: "CUSTOMER_DELETE",
      entityRef: `Customer #${customerId} (${existing.name})`,
    });
  });

  return { status: "ok" };
}
