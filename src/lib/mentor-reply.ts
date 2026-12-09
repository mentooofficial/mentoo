import { createServerFn } from "@tanstack/react-start";

export type MentorReplyKnowledge = {
  title: string;
  type: string;
  content: string | null;
  extracted_text: unknown;
};

export type MentorReplyInput = {
  botName: string;
  prompt: string;
  personality: string;
  knowledge: MentorReplyKnowledge[];
  messages: { role: "user" | "assistant"; content: string }[];
};

export type MentorReplyResult = {
  reply: string;
};

/**
 * Call OpenRouter on the server with the mentor's Twin Vault context.
 * The API key never leaves the server (OPENROUTER_API_KEY).
 */
export const generateMentorReply = createServerFn({ method: "POST" })
  .validator((data: MentorReplyInput) => {
    if (!data || typeof data !== "object") throw new Error("Data tidak valid");
    if (typeof data.botName !== "string" || !data.botName.trim()) {
      throw new Error("Nama mentor wajib");
    }
    if (!Array.isArray(data.messages) || data.messages.length === 0) {
      throw new Error("Riwayat chat kosong");
    }
    const messages = data.messages
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }))
      .slice(-40);
    if (messages.length === 0 || messages[messages.length - 1]?.role !== "user") {
      throw new Error("Belum ada pesan mentee untuk dijawab");
    }
    return {
      botName: data.botName.trim().slice(0, 150),
      prompt: typeof data.prompt === "string" ? data.prompt : "",
      personality: typeof data.personality === "string" ? data.personality : "",
      knowledge: Array.isArray(data.knowledge) ? data.knowledge.slice(0, 20) : [],
      messages,
    };
  })
  .handler(async ({ data }): Promise<MentorReplyResult> => {
    try {
      const { buildMentorSystemPrompt, knowledgeBody, openRouterChat } = await import(
        "@/lib/openrouter.server"
      );

      const knowledge = data.knowledge
        .map((row) => ({
          title: (row.title || "Dokumen").slice(0, 120),
          body: knowledgeBody(row),
        }))
        .filter((k) => k.body.length > 0);

      const system = buildMentorSystemPrompt({
        botName: data.botName,
        prompt: data.prompt,
        personality: data.personality,
        knowledge,
      });

      const reply = await openRouterChat([{ role: "system", content: system }, ...data.messages]);
      return { reply };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(msg || "Gagal membuat jawaban mentor.");
    }
  });
