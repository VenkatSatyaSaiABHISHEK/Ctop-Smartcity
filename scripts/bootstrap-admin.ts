/**
 * One-time server-side Super Admin Bootstrap Script.
 * Usage: npm run bootstrap:admin
 *
 * Requires SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY,
 * BOOTSTRAP_SUPER_ADMIN_EMAIL, and BOOTSTRAP_SUPER_ADMIN_PASSWORD in .env.local or env.
 */
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import * as path from "path";

loadEnv({ path: path.resolve(process.cwd(), ".env.local") });

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const email = process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
  const fullName = process.env.BOOTSTRAP_SUPER_ADMIN_NAME?.trim() || "C-TOP Super Admin";

  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
    process.exit(1);
  }

  if (!email || !password || password.length < 12) {
    console.error(
      "Missing BOOTSTRAP_SUPER_ADMIN_EMAIL or BOOTSTRAP_SUPER_ADMIN_PASSWORD (min 12 chars)."
    );
    process.exit(1);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Check if a super_admin already exists
  const { data: existingAdmins, error: checkError } = await admin
    .from("profiles")
    .select("id, email")
    .eq("role", "super_admin")
    .limit(1);

  if (checkError) {
    console.error("Failed to query profiles table. Have you run the Supabase migration?", checkError.message);
    process.exit(1);
  }

  if (existingAdmins && existingAdmins.length > 0) {
    console.log(`Super Admin already exists (${existingAdmins[0].email}). Bootstrap skipped.`);
    process.exit(0);
  }

  // Create user in Supabase Auth
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, role: "super_admin" },
  });

  if (createError || !created.user) {
    console.error("Failed to create Super Admin auth user:", createError?.message);
    process.exit(1);
  }

  // Insert profile row
  const { error: profileError } = await admin.from("profiles").upsert({
    id: created.user.id,
    email,
    full_name: fullName,
    role: "super_admin",
    status: "active",
  });

  if (profileError) {
    console.error("Failed to create Super Admin profile:", profileError.message);
    process.exit(1);
  }

  // Record audit log
  await admin.from("audit_logs").insert({
    actor_id: created.user.id,
    actor_email: email,
    actor_role: "super_admin",
    action: "BOOTSTRAP_SUPER_ADMIN",
    target_type: "user",
    target_id: created.user.id,
    details: { method: "server_bootstrap_script" },
  });

  console.log(`Successfully bootstrapped C-TOP Super Admin: ${email}`);
}

main().catch((err) => {
  console.error("Unexpected bootstrap error:", err);
  process.exit(1);
});
