import { supabase } from "@/integrations/supabase/browser-client";
import { PHOTO_BUCKET, photoPath } from "@/lib/mentor-profile";

/** Delete every profile photo in the mentor's folder except `keepPath`. */
export async function removeOldPhotos(mentorId: string, keepPath?: string): Promise<void> {
  const store = supabase.storage.from(PHOTO_BUCKET);
  const { data, error } = await store.list(mentorId, { limit: 100 });
  if (error) throw error;
  const stale = (data ?? [])
    .filter((o) => o.name.startsWith("profil-"))
    .map((o) => `${mentorId}/${o.name}`)
    .filter((p) => p !== keepPath);
  if (stale.length > 0) {
    const removed = await store.remove(stale);
    if (removed.error) throw removed.error;
  }
}

/**
 * Upload the new photo, point mentor_bots.photo_url at it, then delete the
 * previous photo(s) from the bucket. The old photo is only deleted after the
 * new one is saved, so a failed upload never leaves the mentor without a photo.
 */
export async function replaceMentorPhoto(mentorId: string, botId: string, file: File): Promise<string> {
  const store = supabase.storage.from(PHOTO_BUCKET);
  const path = photoPath(mentorId, file.type);
  const uploaded = await store.upload(path, file, {
    contentType: file.type,
    cacheControl: "3600",
    upsert: false,
  });
  if (uploaded.error) throw uploaded.error;

  const url = store.getPublicUrl(path).data.publicUrl;
  const { error } = await supabase.from("mentor_bots").update({ photo_url: url }).eq("id", botId);
  if (error) {
    await store.remove([path]);
    throw error;
  }

  try {
    await removeOldPhotos(mentorId, path);
  } catch {
    // The new photo is already saved; a leftover old file is harmless and is
    // removed on the next replacement.
  }
  return url;
}
