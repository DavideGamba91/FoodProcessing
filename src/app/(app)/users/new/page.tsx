import { requirePermission } from "@/lib/auth/guard";
import { NewUserForm } from "./new-user-form";

export default async function NewUserPage() {
  await requirePermission("USERS", "WRITE");

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">New User</h1>
      <NewUserForm />
    </div>
  );
}
