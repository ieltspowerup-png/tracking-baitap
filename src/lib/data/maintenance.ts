import { supabaseAdmin } from "@/lib/supabase/admin";

let lastArchiveRunAt = 0;
const ARCHIVE_INTERVAL_MS = 10 * 60 * 1000;

export async function runClassArchiveMaintenance(): Promise<void> {
  const now = Date.now();
  if (now - lastArchiveRunAt < ARCHIVE_INTERVAL_MS) {
    return;
  }

  lastArchiveRunAt = now;
  try {
    await supabaseAdmin.rpc("refresh_class_lifecycle_statuses");
  } catch {
    // Keep app usable even if migration is not applied yet.
  }

  try {
    await supabaseAdmin.rpc("archive_finished_classes");
  } catch {
    // Keep app usable even if migration is not applied yet.
  }
}
