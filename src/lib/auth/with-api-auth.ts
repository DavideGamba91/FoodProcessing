import "server-only";
import { NextResponse } from "next/server";
import { ApiAuthError } from "@/lib/auth/guard";

const MESSAGE_FOR_STATUS: Record<401 | 403, string> = {
  401: "Authentication required.",
  403: "You do not have permission to perform this action.",
};

/**
 * Wraps a route handler so requireApiPermission()/requireApiSession()
 * failures become a real 401/403 JSON response instead of an uncaught
 * exception. Route handlers stay thin: call the guard first, then their own
 * logic, and let this wrapper handle the rejection path uniformly.
 */
export function withApiAuth<Args extends unknown[]>(
  handler: (request: Request, ...args: Args) => Promise<Response>,
): (request: Request, ...args: Args) => Promise<Response> {
  return async (request, ...args) => {
    try {
      return await handler(request, ...args);
    } catch (error) {
      if (error instanceof ApiAuthError) {
        return NextResponse.json(
          { formErrors: [MESSAGE_FOR_STATUS[error.status]], fieldErrors: {} },
          { status: error.status },
        );
      }
      throw error;
    }
  };
}
