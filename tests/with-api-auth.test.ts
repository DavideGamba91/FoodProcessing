import { describe, it, expect } from "vitest";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { ApiAuthError } from "@/lib/auth/guard";

/**
 * requireSession()/requirePermission() redirect on denial, which is correct
 * for pages and server actions but wrong for a JSON API — a client hitting
 * /api/** expects a 401/403 body, not a 307 to an HTML page (the SDD's own
 * status-code table, section 2, requires 401/403 explicitly). This was
 * caught during Phase 4 manual verification: a denied write returned 200
 * because the test client followed the redirect rather than surfacing it.
 * withApiAuth() is what fixes that — this suite pins the fix in place.
 */
describe("withApiAuth", () => {
  it("turns a thrown ApiAuthError(401) into a 401 JSON response", async () => {
    const handler = withApiAuth(async () => {
      throw new ApiAuthError(401);
    });
    const response = await handler(new Request("http://localhost/api/x"));
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.formErrors).toEqual(["Authentication required."]);
  });

  it("turns a thrown ApiAuthError(403) into a 403 JSON response", async () => {
    const handler = withApiAuth(async () => {
      throw new ApiAuthError(403);
    });
    const response = await handler(new Request("http://localhost/api/x"));
    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.formErrors).toEqual(["You do not have permission to perform this action."]);
  });

  it("passes through the handler's own response when there is no auth error", async () => {
    const handler = withApiAuth(async () => Response.json({ ok: true }, { status: 200 }));
    const response = await handler(new Request("http://localhost/api/x"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("re-throws any non-auth error rather than swallowing it", async () => {
    const handler = withApiAuth(async () => {
      throw new Error("something else broke");
    });
    await expect(handler(new Request("http://localhost/api/x"))).rejects.toThrow(
      "something else broke",
    );
  });
});
