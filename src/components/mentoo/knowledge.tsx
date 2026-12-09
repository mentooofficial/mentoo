import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { Icon } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";
import { removeKnowledgeFiles } from "@/lib/knowledge-storage";
import { fieldErrors } from "@/lib/mentee-profile";
import {
  KNOWLEDGE_ACCEPT,
  KNOWLEDGE_BUCKET,
  KNOWLEDGE_LIMIT,
  extractedTextJson,
  knowledgeFileError,
  knowledgeFilePath,
  knowledgeSchema,
  knowledgeTitleFromFile,
} from "@/lib/mentor-profile";

export type KnowledgeRow = {
  id: string;
  title: string;
  type: string;
  content: string;
  file_url: string | null;
  is_enabled: boolean;
};

type Mode = "text" | "file";
type Picked = { key: string; file: File; error: string | null };

const UPLOAD_CONCURRENCY = 5;

/** Run `task` over `list` with at most `limit` running at once; results keep the list order. */
async function inParallel<T, R>(list: readonly T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array<R>(list.length);
  let next = 0;
  async function worker() {
    while (next < list.length) {
      const i = next++;
      results[i] = await task(list[i] as T);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
  return results;
}

const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;
const fileKey = (f: File) => `${f.name}-${f.size}-${f.lastModified}`;

export function Knowledge({
  mentorUserId,
  botId,
  items,
}: {
  mentorUserId: string;
  botId: string;
  items: KnowledgeRow[];
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<KnowledgeRow | null>(null);
  const [mode, setMode] = useState<Mode>("file");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [replacement, setReplacement] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const slots = Math.max(0, KNOWLEDGE_LIMIT - items.length);
  const full = slots === 0;
  const open = adding || editing !== null;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["knowledge", mentorUserId, botId] });

  function resetForm() {
    setTitle("");
    setContent("");
    setPicked([]);
    setReplacement(null);
    setErrors({});
    setAdding(false);
    setEditing(null);
  }

  function startAdd() {
    resetForm();
    setNotice("");
    setMode("file");
    setAdding(true);
  }

  function startEdit(item: KnowledgeRow) {
    resetForm();
    setNotice("");
    setMode(item.type === "file" ? "file" : "text");
    setTitle(item.title);
    setContent(item.content);
    setEditing(item);
  }

  function pickFiles(list: FileList | null) {
    if (!list) return;
    const problems: string[] = [];
    const next = [...picked];
    for (const file of Array.from(list)) {
      const key = fileKey(file);
      if (next.some((p) => p.key === key)) continue;
      const problem = knowledgeFileError(file);
      if (problem) {
        problems.push(`${file.name}: ${problem}`);
        continue;
      }
      if (next.length >= slots) {
        problems.push(`${file.name}: melebihi sisa slot (${slots} berkas lagi)`);
        continue;
      }
      next.push({ key, file, error: null });
    }
    setPicked(next);
    setErrors(problems.length > 0 ? { file: problems.join("\n") } : {});
  }

  async function addText() {
    const parsed = knowledgeSchema.safeParse({ title, type: "text", content });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setBusy(true);
    const { error } = await supabase.from("knowledge").insert({
      mentor_bot_id: botId,
      title: parsed.data.title,
      type: "text",
      content: parsed.data.content,
      file_url: null,
      extracted_text: extractedTextJson(parsed.data.content),
      is_enabled: true,
    });
    setBusy(false);
    if (error) {
      return setErrors({
        form: error.message.includes("knowledge_limit")
          ? `Basis pengetahuan maksimal ${KNOWLEDGE_LIMIT} entri.`
          : "Entri belum tersimpan. Periksa koneksi lalu coba lagi.",
      });
    }
    setNotice("Pengetahuan teks ditambahkan.");
    resetForm();
    void refresh();
  }

  async function addFiles() {
    if (picked.length === 0) return setErrors({ file: "Pilih minimal satu berkas." });
    setErrors({});
    setBusy(true);
    const failed: Picked[] = [];
    let saved = 0;
    let limitHit = false;

    // Upload several files at once instead of one after another.
    const uploads = await inParallel(picked, UPLOAD_CONCURRENCY, async (p) => {
      const path = knowledgeFilePath(mentorUserId, p.file.name);
      const { error } = await supabase.storage.from(KNOWLEDGE_BUCKET).upload(path, p.file, {
        upsert: false,
        contentType: p.file.type || undefined,
      });
      return { p, path: error ? null : path };
    });
    const uploaded: { p: Picked; path: string }[] = [];
    for (const u of uploads) {
      if (u.path) uploaded.push({ p: u.p, path: u.path });
      else failed.push({ ...u.p, error: "Gagal diunggah" });
    }

    // Save every entry in one database request.
    if (uploaded.length > 0) {
      const base = Date.now();
      const { error } = await supabase.from("knowledge").insert(
        uploaded.map(({ p, path }, i) => ({
          mentor_bot_id: botId,
          title: knowledgeTitleFromFile(p.file.name),
          type: "file",
          content: "",
          file_url: path,
          extracted_text: extractedTextJson(`Sumber file: ${p.file.name}`),
          is_enabled: true,
          created_date: new Date(base + i).toISOString(),
        })),
      );
      if (error) {
        // Don't leave unreferenced files behind in the bucket.
        await removeKnowledgeFiles(uploaded.map((u) => u.path)).catch(() => undefined);
        limitHit = error.message.includes("knowledge_limit");
        for (const { p } of uploaded) {
          failed.push({ ...p, error: limitHit ? "Batas entri tercapai" : "Gagal disimpan" });
        }
      } else {
        saved = uploaded.length;
      }
    }
    setBusy(false);
    void refresh();
    if (failed.length === 0) {
      setNotice(saved === 1 ? "1 berkas ditambahkan." : `${saved} berkas ditambahkan.`);
      return resetForm();
    }
    setPicked(failed);
    if (saved > 0) setNotice(`${saved} berkas ditambahkan.`);
    setErrors({
      form: `${failed.length} berkas belum tersimpan. ${
        limitHit ? `Batas ${KNOWLEDGE_LIMIT} entri tercapai.` : "Periksa koneksi lalu coba lagi."
      }`,
    });
  }

  async function saveEdit(item: KnowledgeRow) {
    const isFile = item.type === "file";
    const parsed = knowledgeSchema.safeParse(
      isFile
        ? { title, type: "file", content: "" }
        : { title, type: "text", content },
    );
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    if (replacement) {
      const problem = knowledgeFileError(replacement);
      if (problem) return setErrors({ file: problem });
    }
    setErrors({});
    setBusy(true);

    let newPath: string | null = null;
    if (isFile && replacement) {
      newPath = knowledgeFilePath(mentorUserId, replacement.name);
      const upload = await supabase.storage.from(KNOWLEDGE_BUCKET).upload(newPath, replacement, {
        upsert: false,
        contentType: replacement.type || undefined,
      });
      if (upload.error) {
        setBusy(false);
        return setErrors({ form: "Berkas belum terunggah. Periksa koneksi lalu coba lagi." });
      }
    }

    const fields = isFile
      ? {
          title: parsed.data.title,
          ...(newPath && replacement
            ? { file_url: newPath, extracted_text: extractedTextJson(`Sumber file: ${replacement.name}`) }
            : {}),
        }
      : {
          title: parsed.data.title,
          content: parsed.data.content,
          extracted_text: extractedTextJson(parsed.data.content),
        };
    const { error } = await supabase.from("knowledge").update(fields).eq("id", item.id);
    if (error) {
      if (newPath) await removeKnowledgeFiles([newPath]).catch(() => undefined);
      setBusy(false);
      return setErrors({ form: "Perubahan belum tersimpan. Periksa koneksi lalu coba lagi." });
    }

    // The new file is saved; now drop the old one so the bucket does not fill up.
    let leftover = false;
    if (newPath && item.file_url && item.file_url !== newPath) {
      try {
        await removeKnowledgeFiles([item.file_url]);
      } catch {
        leftover = true;
      }
    }
    setBusy(false);
    setNotice(
      leftover
        ? "Perubahan tersimpan, tetapi berkas lama belum terhapus dari penyimpanan."
        : "Perubahan tersimpan.",
    );
    resetForm();
    await refresh();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setNotice("");
    if (editing) return void saveEdit(editing);
    return void (mode === "text" ? addText() : addFiles());
  }

  async function toggle(item: KnowledgeRow) {
    const { error } = await supabase
      .from("knowledge")
      .update({ is_enabled: !item.is_enabled })
      .eq("id", item.id);
    setErrors(error ? { list: "Perubahan belum tersimpan. Periksa koneksi lalu coba lagi." } : {});
    await refresh();
  }

  async function removeItem(item: KnowledgeRow) {
    if (!window.confirm(`Hapus “${item.title}”? Berkas di penyimpanan ikut dihapus.`)) return;
    setNotice("");
    const { error } = await supabase.from("knowledge").delete().eq("id", item.id);
    if (error) {
      setErrors({ list: "Entri belum terhapus. Periksa koneksi lalu coba lagi." });
      return void (await refresh());
    }
    let leftover = false;
    if (item.file_url) {
      try {
        await removeKnowledgeFiles([item.file_url]);
      } catch {
        leftover = true;
      }
    }
    setErrors(
      leftover ? { list: "Entri terhapus, tetapi berkasnya belum terhapus dari penyimpanan." } : {},
    );
    if (editing?.id === item.id) resetForm();
    await refresh();
  }

  const fileMode = (editing ? editing.type === "file" : mode === "file") as boolean;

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
            disabled={full || open}
            onClick={startAdd}
          >
            <Icon name="plus" /> Tambah
          </button>
        </div>
      </div>

      {notice && (
        <div className="sm" role="status" style={{ color: "var(--g)", marginBottom: 10 }}>
          ✓ {notice}
        </div>
      )}

      {open && (
        <form
          className="card"
          style={{ padding: 20, marginBottom: 10, overflowWrap: "anywhere", minWidth: 0 }}
          onSubmit={submit}
          noValidate
        >
          <b>{editing ? "Ubah Pengetahuan" : "Tambah Pengetahuan"}</b>

          {!editing && (
            <div className="row" role="radiogroup" aria-label="Bentuk pengetahuan" style={{ marginTop: 12 }}>
              <button
                type="button"
                role="radio"
                aria-checked={mode === "file"}
                className={`btn sm ${mode === "file" ? "" : "out"}`}
                style={{ flex: 1 }}
                disabled={busy}
                onClick={() => {
                  setMode("file");
                  setErrors({});
                }}
              >
                <Icon name="file" /> File
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={mode === "text"}
                className={`btn sm ${mode === "text" ? "" : "out"}`}
                style={{ flex: 1 }}
                disabled={busy}
                onClick={() => {
                  setMode("text");
                  setErrors({});
                }}
              >
                <Icon name="edit" /> Teks
              </button>
            </div>
          )}

          {(editing || mode === "text") && (
            <>
              <label className="l" htmlFor="kb-title">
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
            </>
          )}

          {!fileMode && (
            <>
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
            </>
          )}

          {fileMode && editing && (
            <>
              <div className="m sm" style={{ marginTop: 12 }}>
                Berkas saat ini disimpan di penyimpanan. Pilih berkas baru untuk menggantinya; berkas lama otomatis
                dihapus.
              </div>
              <label className="l" htmlFor="kb-file-replace">
                Ganti berkas (PDF / DOCX / XLSX, opsional)
              </label>
              <input
                id="kb-file-replace"
                className="fi"
                type="file"
                accept={KNOWLEDGE_ACCEPT}
                aria-invalid={errors["file"] ? true : undefined}
                onChange={(e) => {
                  const next = e.target.files?.[0] ?? null;
                  setReplacement(next);
                  const problem = next ? knowledgeFileError(next) : null;
                  setErrors(({ file: _stale, ...rest }) => (problem ? { ...rest, file: problem } : rest));
                }}
              />
            </>
          )}

          {fileMode && !editing && (
            <>
              <label className="l" htmlFor="kb-files">
                Unggah berkas (PDF / DOCX / XLSX)
              </label>
              <input
                id="kb-files"
                className="fi"
                type="file"
                multiple
                accept={KNOWLEDGE_ACCEPT}
                disabled={busy}
                aria-invalid={errors["file"] ? true : undefined}
                onChange={(e) => {
                  pickFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <div className="m sm" style={{ marginTop: 6 }}>
                Bisa memilih beberapa berkas sekaligus. Maksimal {KNOWLEDGE_LIMIT} berkas, masing-masing 10 MB. Sisa
                slot: {slots}. Judul diambil dari nama berkas.
              </div>
              {picked.map((p) => (
                <div
                  className="row"
                  key={p.key}
                  style={{ marginTop: 8, padding: "8px 10px", border: "1px solid var(--l)", borderRadius: 10 }}
                >
                  <span style={{ color: "var(--o)" }}>
                    <Icon name="file" />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b className="sm" style={{ overflowWrap: "anywhere" }}>
                      {p.file.name}
                    </b>
                    <div className="m sm">{mb(p.file.size)}</div>
                    {p.error && (
                      <div className="er" style={{ marginTop: 2, overflowWrap: "anywhere" }}>
                        {p.error}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="ib"
                    disabled={busy}
                    aria-label={`Hapus ${p.file.name} dari daftar`}
                    onClick={() => setPicked(picked.filter((x) => x.key !== p.key))}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              ))}
            </>
          )}

          {errors["file"] && (
            <div className="er" style={{ whiteSpace: "pre-line", overflowWrap: "anywhere", wordBreak: "break-word" }}>
              {errors["file"]}
            </div>
          )}
          {errors["form"] && (
            <div className="er" role="alert">
              {errors["form"]}
            </div>
          )}
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn" type="submit" disabled={busy} style={{ flex: 1 }}>
              {busy
                ? "Menyimpan..."
                : editing
                  ? "Simpan Perubahan"
                  : fileMode && picked.length > 0
                    ? `Simpan ${picked.length} Berkas`
                    : "Simpan"}
            </button>
            <button className="btn out" type="button" disabled={busy} onClick={resetForm}>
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
      {items.length === 0 && !open && (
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
            <div className="m sm">{item.type === "file" ? "File" : "Teks"}</div>
          </div>
          <button
            type="button"
            className={`tg ${item.is_enabled ? "" : "off"}`}
            aria-pressed={item.is_enabled}
            aria-label={`${item.is_enabled ? "Nonaktifkan" : "Aktifkan"} ${item.title}`}
            onClick={() => void toggle(item)}
          />
          <button
            type="button"
            className="ib"
            disabled={busy}
            aria-label={`Ubah ${item.title}`}
            onClick={() => startEdit(item)}
          >
            <Icon name="edit" />
          </button>
          <button
            type="button"
            className="ib"
            disabled={busy}
            aria-label={`Hapus ${item.title}`}
            onClick={() => void removeItem(item)}
          >
            <Icon name="trash" />
          </button>
        </div>
      ))}
    </>
  );
}
