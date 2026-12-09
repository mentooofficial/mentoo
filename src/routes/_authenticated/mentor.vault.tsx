import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import { Knowledge, type KnowledgeRow } from "@/components/mentoo/knowledge";
import { MentorShell, useMentor } from "@/components/mentoo/mentor";
import { Icon, mentorDisplayName, pageHead } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";
import { fieldErrors } from "@/lib/mentee-profile";
import { chatbotSchema } from "@/lib/mentor-profile";

export const Route = createFileRoute("/_authenticated/mentor/vault")({
  head: () =>
    pageHead("Twin Vault – Mentoo", "Kelola basis pengetahuan dan personalisasi Mentor-Twin Anda."),
  component: Vault,
});

function Vault() {
  const mentor = useMentor();
  const bot = useQuery({
    queryKey: ["mentor-bot", mentor.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("mentor_bots")
        .select("id, prompt, personality, name")
        .eq("mentor_user_id", mentor.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const knowledge = useQuery({
    queryKey: ["knowledge", mentor.id, bot.data?.id],
    enabled: !!bot.data?.id,
    queryFn: async () => {
      const botId = bot.data?.id;
      if (!botId) return [];
      const { data, error } = await supabase
        .from("knowledge")
        .select("id, title, type, content, file_url, is_enabled")
        .eq("mentor_bot_id", botId)
        .order("created_date");
      if (error) throw error;
      return (data ?? []) as KnowledgeRow[];
    },
  });

  return (
    <MentorShell on="/mentor/vault">
      <h3 className="pt" style={{ fontSize: 26 }}>
        Twin Vault
      </h3>
      <p className="pd">Kelola basis pengetahuan &amp; personalisasi mentor AI</p>
      {bot.isError || knowledge.isError ? (
        <div className="card" style={{ padding: 24 }} role="alert">
          <b>Data belum bisa dimuat.</b>
          <p className="m" style={{ margin: "4px 0 14px" }}>
            Periksa koneksi lalu coba lagi. Pastikan tabel <code>knowledge</code> sudah dijalankan di
            Supabase.
          </p>
          <button
            className="btn"
            type="button"
            onClick={() => {
              void bot.refetch();
              void knowledge.refetch();
            }}
          >
            Coba lagi
          </button>
        </div>
      ) : bot.isPending ? null : (
        <BotForm
          mentorUserId={mentor.id}
          mentorName={mentorDisplayName(mentor.full_name)}
          institution={mentor.bot?.institution ?? ""}
          botId={bot.data?.id ?? null}
          initial={{
            prompt: bot.data?.prompt ?? "",
            personality: bot.data?.personality ?? "",
          }}
        />
      )}
      {bot.data?.id && knowledge.data ? (
        <Knowledge mentorUserId={mentor.id} botId={bot.data.id} items={knowledge.data} />
      ) : null}
    </MentorShell>
  );
}

function BotForm({
  mentorUserId,
  mentorName,
  institution,
  botId,
  initial,
}: {
  mentorUserId: string;
  mentorName: string;
  institution: string;
  botId: string | null;
  initial: { prompt: string; personality: string };
}) {
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = useState(initial.prompt);
  const [personality, setPersonality] = useState(initial.personality);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = chatbotSchema.safeParse({ prompt, personality });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setState("saving");
    // UPDATE grant mentor_bots tidak mencakup mentor_user_id — jangan kirim kolom itu saat update.
    const fields = {
      name: mentorName,
      institution,
      prompt: parsed.data.prompt,
      personality: parsed.data.personality,
      is_active: true,
    };
    const { error } = botId
      ? await supabase.from("mentor_bots").update(fields).eq("id", botId)
      : await supabase.from("mentor_bots").insert({ ...fields, mentor_user_id: mentorUserId });
    if (error) {
      setState("idle");
      console.error("Simpan personalisasi gagal:", error);
      const raw = error.message ?? "";
      let form: string;
      if (error.code === "23514" || /check constraint/i.test(raw)) {
        form =
          "Teks masih ditolak batas panjang di database. Jalankan sql/remove_bot_text_limits.sql di Supabase SQL Editor, lalu muat ulang halaman ini dan simpan lagi. " +
          (raw ? `Detail: ${raw}` : "");
      } else if (error.code === "42501" || /permission|privilege/i.test(raw)) {
        form =
          "Personalisasi belum tersimpan karena izin kolom. Muat ulang halaman lalu coba lagi. " +
          (raw ? `Detail: ${raw}` : "");
      } else {
        form =
          "Personalisasi belum tersimpan. Periksa koneksi lalu coba lagi. " +
          (raw ? `Detail: ${raw}` : "");
      }
      return setErrors({ form });
    }
    setState("saved");
    await queryClient.invalidateQueries({ queryKey: ["mentor-bot", mentorUserId] });
    await queryClient.invalidateQueries({ queryKey: ["mentor", mentorUserId] });
  }

  return (
    <>
      <h4 className="row b" style={{ marginBottom: 12, fontSize: 17 }}>
        <span style={{ color: "var(--b)" }}>
          <Icon name="spk" />
        </span>
        Personalisasi Chatbot
      </h4>
      <form className="card" style={{ padding: 24 }} onSubmit={submit} noValidate>
        <label className="l" style={{ marginTop: 0 }} htmlFor="bot-prompt">
          Prompt / Perintah
        </label>
        <textarea
          id="bot-prompt"
          className="fi"
          style={{ minHeight: 105 }}
          value={prompt}
          placeholder="Contoh: Anda adalah seorang spesialis di bidang desain web-app"
          aria-invalid={errors["prompt"] ? true : undefined}
          onChange={(e) => {
            setPrompt(e.target.value);
            setState("idle");
          }}
        />
        {errors["prompt"] && <div className="er">{errors["prompt"]}</div>}
        <label className="l" htmlFor="bot-personality">
          Personalitas &amp; Gaya Bicara
        </label>
        <textarea
          id="bot-personality"
          className="fi"
          style={{ minHeight: 80 }}
          value={personality}
          placeholder="Contoh: Santai"
          aria-invalid={errors["personality"] ? true : undefined}
          onChange={(e) => {
            setPersonality(e.target.value);
            setState("idle");
          }}
        />
        {errors["personality"] && <div className="er">{errors["personality"]}</div>}
        {errors["form"] && (
          <div className="er" role="alert">
            {errors["form"]}
          </div>
        )}
        <button className="btn" type="submit" disabled={state === "saving"} style={{ width: "100%", marginTop: 16 }}>
          {state === "saved" ? (
            <span role="status">✓ Tersimpan</span>
          ) : (
            <>
              <Icon name="save" /> {state === "saving" ? "Menyimpan..." : "Simpan Personalisasi"}
            </>
          )}
        </button>
      </form>
    </>
  );
}
