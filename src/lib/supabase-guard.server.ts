/**
 * Boot-time guard: the server must talk to the GotaOfferr Supabase project and
 * nothing else.
 *
 * A wrong project is the worst kind of silent failure — every page renders, but
 * accounts, plans and usage come from someone else's database. So a mismatch is
 * fatal on purpose: the isolate refuses to serve, and an ops alert goes out.
 * A *missing* key is loud but not fatal, so guest flows keep working while the
 * secret is put back.
 */
import {
  EXPECTED_SUPABASE_PROJECT_REF,
  projectRefFromKey,
  projectRefFromUrl,
} from "./supabase-guard";

let checked = false;

export function assertSupabaseProject(): void {
  if (checked) return;
  checked = true;

  const url = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"] ?? null;
  const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? null;

  const urlRef = projectRefFromUrl(url);
  const keyRef = projectRefFromKey(serviceKey);

  const wrong: string[] = [];
  if (urlRef !== EXPECTED_SUPABASE_PROJECT_REF) {
    wrong.push(`SUPABASE_URL points at ${urlRef ?? "an unknown project"}`);
  }
  // A service-role key for another project is fatal; a missing one only alerts.
  if (serviceKey && keyRef !== null && keyRef !== EXPECTED_SUPABASE_PROJECT_REF) {
    wrong.push(`SUPABASE_SERVICE_ROLE_KEY belongs to ${keyRef}`);
  }

  const missing: string[] = [];
  if (!url) missing.push("SUPABASE_URL is not set");
  if (!serviceKey) missing.push("SUPABASE_SERVICE_ROLE_KEY is not set");

  if (wrong.length === 0 && missing.length === 0) return;

  const detail = [...wrong, ...missing].join("; ");
  // Never log the key itself, only the project it belongs to.
  const message = `Supabase project guard: expected ${EXPECTED_SUPABASE_PROJECT_REF}; ${detail}`;
  console.error(message);

  void import("./ops-alert.server")
    .then((m) => m.opsAlert("supabase-project-mismatch", detail))
    .catch(() => {});

  if (wrong.length > 0) throw new Error(message);
}
