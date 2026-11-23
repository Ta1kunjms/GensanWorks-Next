import "server-only";
import { supabaseAdmin } from "@/lib/supabase";
import { userStoragePrefixes, type AnonymizableRole } from "@/lib/account-anonymization";

// Deletes every uploaded file of one user (adviser review Round 2, F1).
// Used by stage-2 anonymization; idempotent (a second run finds nothing).

async function listFiles(bucket: string, prefix: string, depth = 0): Promise<string[]> {
  const { data, error } = await supabaseAdmin.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error) throw new Error(`storage list failed for ${bucket}`);
  const out: string[] = [];
  for (const entry of data ?? []) {
    const path = `${prefix}/${entry.name}`;
    // Folders come back without an id; employer documents sit one level deeper.
    if (!entry.id && depth < 2) out.push(...(await listFiles(bucket, path, depth + 1)));
    else if (entry.id) out.push(path);
  }
  return out;
}

/** Removes the user's files from all upload buckets. Returns how many were removed per bucket. */
export async function removeUserFiles(role: AnonymizableRole, userId: string): Promise<Record<string, number>> {
  const removed: Record<string, number> = {};
  for (const { bucket, prefix } of userStoragePrefixes(role, userId)) {
    const paths = await listFiles(bucket, prefix);
    removed[bucket] = 0;
    for (let i = 0; i < paths.length; i += 100) {
      const chunk = paths.slice(i, i + 100);
      const { error } = await supabaseAdmin.storage.from(bucket).remove(chunk);
      if (error) throw new Error(`storage remove failed for ${bucket}`);
      removed[bucket] += chunk.length;
    }
  }
  return removed;
}
