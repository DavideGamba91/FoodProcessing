/**
 * Production bootstrap.
 *
 * A freshly migrated database is not merely empty, it is unusable: `can()` /
 * `canLevel()` in src/lib/auth/permissions.ts read RolePermission from the
 * database, so with no grant rows every page redirects to /forbidden, and
 * createUser() in src/server/users.ts requires an already-authenticated
 * Administrator, so the first account cannot be made through the UI. This
 * script resolves both, and nothing else.
 *
 * Unlike prisma/seed.ts it creates NO demo products, NO customer and NO
 * accounts beyond the single Administrator — the remaining roles are created
 * through /users once someone can log in.
 *
 * Run against the Neon *direct* (unpooled) connection:
 *   $env:DATABASE_URL="<neon direct string>"
 *   $env:ADMIN_USERNAME="admin"
 *   npm run db:bootstrap:prod
 *
 * Leave ADMIN_PASSWORD unset to be prompted, which keeps the password out of
 * shell history and out of the process environment.
 */
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

import { applyExpenseCategories, applyProductCategories, applyPermissionMatrix } from "./seed-data";

const prisma = new PrismaClient();

/**
 * Matches BCRYPT_COST in src/lib/auth/password.ts. That module cannot be
 * imported here — it starts with `import "server-only"`, which throws outside
 * a Next.js build — so the cost factor is duplicated rather than shared. It
 * must stay in step with it, or hashes written here will not verify at login.
 */
const BCRYPT_COST = 10;

const MIN_PASSWORD_LENGTH = 12;

/** Published in README.md as a development credential; never valid here. */
const FORBIDDEN_PASSWORDS = new Set(["password123", "changeme", "admin"]);

/**
 * Reads a password from the terminal without echoing it.
 *
 * Uses raw mode on stdin rather than readline: readline's own echo suppression
 * requires overriding an internal, and doing so also swallows the prompt, which
 * makes the script look like it has hung rather than like it is waiting.
 */
async function promptPassword(prompt: string): Promise<string> {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== "function") {
    throw new Error(
      "ADMIN_PASSWORD is not set and stdin is not an interactive terminal, so it cannot be " +
        "prompted for. Set ADMIN_PASSWORD in the environment and re-run.",
    );
  }

  process.stdout.write(prompt);
  input.setRawMode(true);
  input.resume();
  input.setEncoding("utf8");

  try {
    return await new Promise<string>((resolve, reject) => {
      let value = "";
      const onData = (chunk: string) => {
        for (const ch of chunk) {
          if (ch === "\r" || ch === "\n") {
            input.removeListener("data", onData);
            resolve(value);
            return;
          }
          if (ch === "\u0003") {
            input.removeListener("data", onData);
            reject(new Error("Cancelled."));
            return;
          }
          if (ch === "\u007f" || ch === "\b") {
            value = value.slice(0, -1);
            continue;
          }
          // Ignore remaining control characters (arrow keys, escapes).
          if (ch >= " ") value += ch;
        }
      };
      input.on("data", onData);
    });
  } finally {
    input.setRawMode(false);
    input.pause();
    process.stdout.write("\n");
  }
}

function assertPasswordAcceptable(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Admin password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (FORBIDDEN_PASSWORDS.has(password.toLowerCase())) {
    throw new Error("That password is a documented development credential. Choose another.");
  }
}

async function main(): Promise<void> {
  const forcePassword = process.argv.includes("--force-password");
  const resetPermissions = process.argv.includes("--reset-permissions");
  const username = process.env.ADMIN_USERNAME?.trim() || "admin";

  console.log(`Bootstrapping production database (admin username: ${username})...`);

  const categoryCount = await applyExpenseCategories(prisma);
  console.log(`  expense categories: ${categoryCount}`);

  const productCategoryCount = await applyProductCategories(prisma);
  console.log(`  product categories: ${productCategoryCount}`);

  // An Administrator can edit the grid at runtime via /users/permissions, so
  // re-running this script must not silently revert their decisions. Writing
  // the defaults only into an empty table keeps the script safe to re-run.
  const existingGrants = await prisma.rolePermission.count();
  if (existingGrants === 0 || resetPermissions) {
    const grantCount = await applyPermissionMatrix(prisma);
    console.log(
      `  permission grants: ${grantCount}${resetPermissions && existingGrants > 0 ? " (reset to defaults)" : ""}`,
    );
  } else {
    console.log(
      `  permission grants: ${existingGrants} already present, left untouched ` +
        "(pass --reset-permissions to restore defaults)",
    );
  }

  const existing = await prisma.user.findUnique({ where: { username } });

  if (existing && !forcePassword) {
    // Deliberately not an upsert: an upsert with the password in its `update`
    // branch would silently reset a live production credential on every run.
    console.log(`  admin: "${username}" already exists, password left unchanged.`);
    console.log("     (pass --force-password to reset it)");
    console.log("Bootstrap complete.");
    return;
  }

  const password = process.env.ADMIN_PASSWORD ?? (await promptPassword("Admin password: "));
  assertPasswordAcceptable(password);
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  if (existing) {
    await prisma.user.update({
      where: { username },
      data: { passwordHash, role: Role.ADMINISTRATOR, active: true, deletedAt: null },
    });
    console.log(`  admin: password for "${username}" reset.`);
  } else {
    await prisma.user.create({
      data: { username, passwordHash, role: Role.ADMINISTRATOR, active: true },
    });
    console.log(`  admin: "${username}" created.`);
  }

  console.log("Bootstrap complete.");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e instanceof Error ? `\nBootstrap failed: ${e.message}` : e);
    // Disconnect, then set the exit code rather than calling process.exit()
    // from a .finally(): an async finally settles after the catch and would
    // reset the status back to 0, reporting a failed bootstrap as success.
    await prisma.$disconnect().catch(() => {});
    process.exitCode = 1;
  });
