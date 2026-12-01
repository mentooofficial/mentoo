import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import { MentorShell, useMentor } from "@/components/mentoo/mentor";
import { Icon, pageHead } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/client";
import { fieldErrors } from "@/lib/mentee-profile";
import { KNOWLEDGE_LIMIT, chatbotSchema, knowledgeSchema } from "@/lib/mentor-profile";

export const Route = createFileRoute("/_authenticated/mentor/vault")({
  head: () =>
    pageHead("Twin Vault – Mentoo", "Kelola basis pengetahuan dan personalisasi Mentor-Twin Anda."),
  component: Vault,
});

function Vault() {
  const mentor = useMentor();
  const bot = useQuery({
    queryKey: ["mentor-chatbot", mentor.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("mentor_chatbots")
        .select("prompt, personality")
        .eq("mentor_id", mentor.id)
        .maybeSingle();
      if (error) throw error;
      return data ?? { prompt: "", personality: "" };
    },
  });
  const knowledge = useQuery({
    queryKey: ["mentor-knowledge", mentor.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("mentor_knowledge")
        .select("id, title, is_active")
        .eq("mentor_id", mentor.id)
        .order("created_at");
      if (error) throw error;
      return data;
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
            Periksa koneksi lalu coba lagi.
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
      ) : (
        bot.data &&
        knowledge.data && (
          <>
            <BotForm mentorId={mentor.id} initial={bot.data} />
            <Knowledge mentorId={mentor.id} items={knowledge.data} />
          </>
        )
      )}
    </MentorShell>
  );
}

function BotForm({ mentorId, initial }: { mentorId: string; initial: { prompt: string; personality: string } }) {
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
    const { error } = await supabase.from("mentor_chatbots").upsert({ mentor_id: mentorId, ...parsed.data });
    if (error) {
      setState("idle");
      return setErrors({ form: "Personalisasi belum tersimpan. Periksa koneksi lalu coba lagi." });
    }
    setState("saved");
    await queryClient.invalidateQueries({ queryKey: ["mentor-chatbot", mentorId] });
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
          maxLength={4000}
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
          maxLength={1000}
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

function Knowledge({
  mentorId,
  items,
}: {
  mentorId: string;
  items: { id: string; title: string; is_active: boolean }[];
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const full = items.length >= KNOWLEDGE_LIMIT;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["mentor-knowledge", mentorId] });

  async function add(e: FormEvent) {
    e.preventDefault();
    const parsed = knowledgeSchema.safeParse({ title, content });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setBusy(true);
    const { error } = await supabase.from("mentor_knowledge").insert({ mentor_id: mentorId, ...parsed.data });
    setBusy(false);
    if (error) {
      return setErrors({
        form: error.message.includes("mentor_knowledge_limit")
          ? `Basis pengetahuan maksimal ${KNOWLEDGE_LIMIT} entri.`
          : "Entri belum tersimpan. Periksa koneksi lalu coba lagi.",
      });
    }
    setTitle("");
    setContent("");
    setAdding(false);
    await refresh();
  }

  async function change(run: () => PromiseLike<{ error: unknown }>) {
    const { error } = await run();
    setErrors(error ? { list: "Perubahan belum tersimpan. Periksa koneksi lalu coba lagi." } : {});
    await refresh();
  }

  return (
    <>
      <div className="row sp" style={{ margin: "26px 0 12px" }}>
        <h4 className="row b" style={{ fontSize: 17 }}>
          <span style={{ color: "var(--o)" }}>
            <Icon name="db" />
          </span>
          Basis Pengetahuan
        </h4>
        <div className="row">
          <span className="m sm">
            {items.length}/{KNOWLEDGE_LIMIT}
          </span>
          <button
            className="btn o sm"
            type="button"
            style={{ padding: "8px 14px" }}
            disabled={full || adding}
            onClick={() => setAdding(true)}
          >
            <Icon name="plus" /> Tambah
          </button>
        </div>
      </div>
      {adding && (
        <form className="card" style={{ padding: 20, marginBottom: 10 }} onSubmit={add} noValidate>
          <label className="l" style={{ marginTop: 0 }} htmlFor="kb-title">
            Judul
          </label>
          <input
            id="kb-title"
            className="fi"
            value={title}
            maxLength={120}
            placeholder="Contoh: Panduan menyusun proposal skripsi"
            aria-invalid={errors["title"] ? true : undefined}
            onChange={(e) => setTitle(e.target.value)}
          />
          {errors["title"] && <div className="er">{errors["title"]}</div>}
          <label className="l" htmlFor="kb-content">
            Isi Pengetahuan
          </label>
          <textarea
            id="kb-content"
            className="fi"
            style={{ minHeight: 120 }}
            value={content}
            maxLength={20000}
            placeholder="Tulis materi yang perlu diketahui Mentor-Twin Anda"
            aria-invalid={errors["content"] ? true : undefined}
            onChange={(e) => setContent(e.target.value)}
          />
          {errors["content"] && <div className="er">{errors["content"]}</div>}
          {errors["form"] && (
            <div className="er" role="alert">
              {errors["form"]}
            </div>
          )}
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn" type="submit" disabled={busy} style={{ flex: 1 }}>
              {busy ? "Menyimpan..." : "Simpan"}
            </button>
            <button
              className="btn out"
              type="button"
              onClick={() => {
                setAdding(false);
                setErrors({});
              }}
            >
              Batal
            </button>
          </div>
        </form>
      )}
      {errors["list"] && (
        <div className="er" role="alert" style={{ marginBottom: 10 }}>
          {errors["list"]}
        </div>
      )}
      {items.length === 0 && !adding && (
        <div className="card m" style={{ padding: "16px", textAlign: "center" }}>
          Belum ada basis pengetahuan. Tekan Tambah untuk menambahkan.
        </div>
      )}
      {items.map((item) => (
        <div className="card row item" style={{ marginBottom: 10, padding: "12px 16px" }} key={item.id}>
          <span style={{ color: "var(--o)" }}>
            <Icon name="file" />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b style={{ overflowWrap: "anywhere" }}>{item.title}</b>
            <div className="m sm">Teks</div>
          </div>
          <button
            type="button"
            className={`tg ${item.is_active ? "" : "off"}`}
            aria-pressed={item.is_active}
            aria-label={`Aktifkan ${item.title}`}
            onClick={() =>
              void change(() =>
                supabase.from("mentor_knowledge").update({ is_active: !item.is_active }).eq("id", item.id),
              )
            }
          />
          <button
            type="button"
            className="ib"
            aria-label={`Hapus ${item.title}`}
            onClick={() => void change(() => supabase.from("mentor_knowledge").delete().eq("id", item.id))}
          >
            <Icon name="trash" />
          </button>
        </div>
      ))}
    </>
  );
}
