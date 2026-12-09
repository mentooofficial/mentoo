import { supabase } from "@/integrations/supabase/browser-client";
import { KNOWLEDGE_BUCKET } from "@/lib/mentor-profile";

/** Delete files from the Twin Vault bucket. Throws when the storage call fails. */
export async function removeKnowledgeFiles(paths: readonly string[]): Promise<void> {
  const list = paths.filter(Boolean);
  if (list.length === 0) return;
  const { error } = await supabase.storage.from(KNOWLEDGE_BUCKET).remove([...list]);
  if (error) throw error;
}

/** Delete every Twin Vault file of a mentor (used when the mentor profile is deleted). */
export async function removeAllKnowledgeFiles(mentorId: string): Promise<void> {
  const store = supabase.storage.from(KNOWLEDGE_BUCKET);
  const { data, error } = await store.list(mentorId, { limit: 1000 });
  if (error) throw error;
  const paths = (data ?? []).filter((o) => o.id).map((o) => `${mentorId}/${o.name}`);
  await removeKnowledgeFiles(paths);
}
