import { supabaseAdmin } from "@/lib/supabase/admin";

export async function createSignedFileUrl(filePath: string | null, expiresInSeconds = 900): Promise<string | null> {
  if (!filePath) {
    return null;
  }

  const { data, error } = await supabaseAdmin.storage
    .from("homework-files")
    .createSignedUrl(filePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    return null;
  }

  return data.signedUrl;
}
