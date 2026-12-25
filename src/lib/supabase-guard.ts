/**
 * One place that says which Supabase project this build is allowed to talk to.
 *
 * GotaOfferr runs on its own project (RRAK). A deploy once carried the URL of a
 * different project by accident; nothing failed loudly, the site simply served
 * the wrong database. So the ref is pinned here, the server refuses to boot on a
 * mismatch, and the client logs a loud error instead of running half-broken.
 *
 * Change the project on purpose: edit these two lines, nothing else.
 */
export const EXPECTED_SUPABASE_PROJECT_REF = "ldoscymmtwhctaokkiaz";
export const EXPECTED_SUPABASE_URL = `https://${EXPECTED_SUPABASE_PROJECT_REF}.supabase.co`;

/** Project ref from a Supabase URL, or null when the URL is missing/not Supabase. */
export function projectRefFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /^https?:\/\/([a-z0-9]{16,32})\.supabase\.(co|in)\b/i.exec(url.trim());
  return m ? m[1].toLowerCase() : null;
}

/**
 * Project ref from a service-role / anon key, read out of the JWT payload.
 * Returns null for the newer `sb_secret_…` / `sb_publishable_…` key formats,
 * which carry no project ref of their own.
 */
export function projectRefFromKey(key: string | null | undefined): string | null {
  if (!key) return null;
  const parts = key.trim().split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    const ref = payload?.ref;
    return typeof ref === "string" ? ref.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function isExpectedSupabaseUrl(url: string | null | undefined): boolean {
  return projectRefFromUrl(url) === EXPECTED_SUPABASE_PROJECT_REF;
}
