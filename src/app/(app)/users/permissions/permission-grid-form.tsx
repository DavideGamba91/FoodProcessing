"use client";

import { useActionState } from "react";
import { savePermissionsAction, type SavePermissionsState } from "./actions";
import {
  ROLES,
  RESOURCES,
  ACTIONS,
  ROLE_LABELS,
  RESOURCE_LABELS,
  type PermissionMatrix,
} from "@/lib/auth/permissions.constants";
import { Button } from "@/components/ui/button";
import { BlockingBanner } from "@/components/ui/blocking-banner";

const initialState: SavePermissionsState = { status: "idle" };

/**
 * One checkbox grid per section, rows = roles, columns = the 4 CRUD
 * actions. AUDIT_LOG is rendered read-only (no checkboxes) because no role
 * has any write capability there — see the module comment in
 * lib/auth/permissions.ts for why that is not just an unset default.
 */
export function PermissionGridForm({ matrix }: { matrix: PermissionMatrix }) {
  const [state, formAction, isPending] = useActionState(savePermissionsAction, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-8">
      {state.status === "error" && <BlockingBanner title="Could not save permissions" reason={state.message} />}

      {RESOURCES.map((resource) => (
        <section key={resource} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{RESOURCE_LABELS[resource]}</h2>
          <div className="overflow-x-auto">
            <table className="w-full max-w-xl text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-left text-muted">
                  <th scope="col" className="py-1 pr-3 font-medium">
                    Role
                  </th>
                  {ACTIONS.map((action) => (
                    <th key={action} scope="col" className="px-2 py-1 text-center font-medium">
                      {action.charAt(0) + action.slice(1).toLowerCase()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROLES.map((role) => (
                  <tr key={role} className="border-b border-border-subtle last:border-0">
                    <td className="py-1.5 pr-3">{ROLE_LABELS[role]}</td>
                    {ACTIONS.map((action) => {
                      const fieldName = `grant.${role}.${resource}.${action}`;
                      const checked = matrix[role][resource][action];
                      return (
                        <td key={action} className="px-2 py-1.5 text-center">
                          {resource === "AUDIT_LOG" ? (
                            <input type="checkbox" checked={checked} disabled readOnly aria-label={fieldName} />
                          ) : (
                            <input
                              type="checkbox"
                              name={fieldName}
                              defaultChecked={checked}
                              aria-label={fieldName}
                            />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      <div>
        <Button type="submit" pending={isPending}>
          {isPending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
