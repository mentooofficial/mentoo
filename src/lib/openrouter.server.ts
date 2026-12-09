/**
 * Server-only OpenRouter helpers. Import from createServerFn handlers only —
 * never from browser code (the API key must stay on the server).
 */

export const OPENROUTER_MODELS = [
  // OpenRouter's free router — currently the only free id that resolves reliably.
  "openrouter/free",
  // Named free slots (kept as fallbacks; often 404 when the free pool rotates).
  "deepseek/deepseek-chat-v3-0324:free",
  "meta-llama/llama-3.3-70b-instruct:free",
] as const;

export type ChatTurn = { role: "system" | "user" | "assistant"; content: string };

function openRouterKey(): string {
  // Dot access so Vite `define` in vite.config.ts can inject the .env.local value.
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key) {
    throw new Error(
      "OPENROUTER_API_KEY belum diset. Tambahkan di Secrets (Lovable) atau di file .env.local.",
    );
  }
  return key;
}

export async function openRouterChat(messages: ChatTurn[]): Promise<string> {
  const key = openRouterKey();
  let lastError = "OpenRouter tidak merespons.";

  for (const model of OPENROUTER_MODELS) {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "https://mentoo.app",
        "X-Title": "Mentoo",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.6,
        // Keep replies shorter so free models finish faster.
        max_tokens: 900,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      lastError = `OpenRouter ${res.status}${body ? `: ${body.slice(0, 240)}` : ""}`;
      // Try the next free model on rate-limit / model unavailable.
      if (res.status === 404 || res.status === 429 || res.status >= 500) continue;
      throw new Error(lastError);
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string | null } }[];
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (text) return text.slice(0, 20000);
    lastError = "Model mengembalikan jawaban kosong.";
  }

  throw new Error(lastError);
}

export function buildMentorSystemPrompt(opts: {
  botName: string;
  prompt: string;
  personality: string;
  knowledge: { title: string; body: string }[];
}): string {
  const style = opts.personality.trim() || "ramah, jelas, dan membantu";
  const mentorPrompt = opts.prompt.trim() || "(belum diisi mentor)";
  const vault =
    opts.knowledge.length === 0
      ? "(Twin Vault masih kosong — jangan mengarang fakta spesifik mentor.)"
      : opts.knowledge
          .map((k, i) => `### ${i + 1}. ${k.title}\n${k.body}`)
          .join("\n\n")
          .slice(0, 14000);

  return [
    `Anda adalah Mentor-Twin bernama "${opts.botName}" di platform Mentoo.`,
    `Gaya bicara / personalitas: ${style}`,
    `Instruksi / prompt dari mentor asli:`,
    mentorPrompt,
    "",
    "Aturan penting:",
    "1. Jawab SELALU berdasar Twin Vault (basis pengetahuan) di bawah, plus instruksi mentor di atas.",
    "2. Jika Twin Vault tidak berisi jawaban, katakan dengan jujur bahwa materi itu belum ada di vault mentor, lalu bantu dengan pertanyaan klarifikasi atau langkah umum yang aman — jangan mengarang data pribadi mentor.",
    "3. Tetap dalam karakter Mentor-Twin; jangan menyebut Anda model AI generik atau OpenRouter.",
    "4. Balas dalam bahasa yang dipakai mentee (default: Bahasa Indonesia).",
    "5. Jawaban ringkas, konkret, dan actionable.",
    "",
    "## Twin Vault (basis pengetahuan mentor)",
    vault,
  ].join("\n");
}

/** Pull readable text from a knowledge row's content / extracted_text JSON. */
export function knowledgeBody(row: {
  type: string;
  content: string | null;
  extracted_text: unknown;
}): string {
  if (row.type === "text" && row.content?.trim()) return row.content.trim();
  const extracted = row.extracted_text;
  if (extracted && typeof extracted === "object" && !Array.isArray(extracted)) {
    const text = (extracted as { text_content?: unknown }).text_content;
    if (typeof text === "string" && text.trim()) return text.trim();
  }
  if (row.content?.trim()) return row.content.trim();
  return "";
}
