import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";

import { Icon } from "@/components/mentoo/ui";
import { fieldErrors } from "@/lib/mentee-profile";
import {
  REASON_MAX,
  cancelPasswordRequest,
  fetchLatestRequest,
  newPasswordSchema,
  passwordErrorText,
  passwordRequestKey,
  requestPasswordChange,
  setNewPassword,
} from "@/lib/mentor-password";

const box = { padding: 20, margin: "0 0 18px" } as const;

// Mentor-side password change: ask the admin for permission, then set the new password.
export function PasswordChangeCard({ mentorId }: { mentorId: string }) {
  const qc = useQueryClient();
  const key = passwordRequestKey(mentorId);
  const latest = useQuery({ queryKey: key, queryFn: () => fetchLatestRequest(mentorId) });
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState("");

  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const request = useMutation({
    mutationFn: () => requestPasswordChange(reason),
    onSuccess: async () => {
      setReason("");
      setErrors({});
      setDone("");
      await refresh();
    },
    onError: (err) => setErrors({ form: passwordErrorText(err) }),
  });

  const cancel = useMutation({
    mutationFn: cancelPasswordRequest,
    onSuccess: async () => {
      setErrors({});
      await refresh();
    },
    onError: (err) => setErrors({ form: passwordErrorText(err) }),
  });

  const change = useMutation({
    mutationFn: (value: string) => setNewPassword(value),
    onSuccess: async () => {
      setPassword("");
      setConfirm("");
      setShowPw(false);
      setErrors({});
      setDone("Kata sandi berhasil diganti. Gunakan kata sandi baru saat masuk berikutnya.");
      await refresh();
    },
    onError: (err) => setErrors({ form: passwordErrorText(err) }),
  });

  function submitNew(e: FormEvent) {
    e.preventDefault();
    const parsed = newPasswordSchema.safeParse({ password, confirm });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    change.mutate(parsed.data.password);
  }

  const status = latest.data?.status;
  const busy = request.isPending || cancel.isPending || change.isPending;

  let body: ReactNode;
  if (latest.isPending) {
    body = <div className="m sm">Memuat status permintaan...</div>;
  } else if (latest.isError) {
    body = (
      <div className="er" role="alert">
        {passwordErrorText(latest.error)}
      </div>
    );
  } else if (status === "pending") {
    body = (
      <>
        <div className="m sm">
          Permintaan ganti kata sandi sudah dikirim dan menunggu persetujuan admin. Anda akan bisa memasukkan kata
          sandi baru di sini setelah disetujui.
        </div>
        <button
          className="btn out sm"
          type="button"
          style={{ marginTop: 12 }}
          disabled={busy}
          onClick={() => cancel.mutate()}
        >
          {cancel.isPending ? "Membatalkan..." : "Batalkan Permintaan"}
        </button>
      </>
    );
  } else if (status === "approved") {
    body = (
      <form onSubmit={submitNew} noValidate>
        <div className="sm" style={{ color: "var(--g)", marginBottom: 6 }}>
          ✓ Permintaan disetujui admin. Masukkan kata sandi baru Anda. Kata sandi lama akan diganti.
        </div>
        <label className="b sm" htmlFor="mentor-new-password">
          Kata Sandi Baru
        </label>
        <div className="pw">
          <input
            id="mentor-new-password"
            className="fi"
            type={showPw ? "text" : "password"}
            autoComplete="new-password"
            maxLength={72}
            value={password}
            aria-invalid={errors["password"] ? true : undefined}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            aria-label={showPw ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            aria-pressed={showPw}
            onClick={() => setShowPw((v) => !v)}
          >
            <Icon name={showPw ? "eyeoff" : "eye"} />
          </button>
        </div>
        {errors["password"] && <div className="er">{errors["password"]}</div>}
        <label className="b sm" htmlFor="mentor-confirm-password" style={{ marginTop: 10, display: "block" }}>
          Ulangi Kata Sandi Baru
        </label>
        <input
          id="mentor-confirm-password"
          className="fi"
          type={showPw ? "text" : "password"}
          autoComplete="new-password"
          maxLength={72}
          value={confirm}
          aria-invalid={errors["confirm"] ? true : undefined}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {errors["confirm"] && <div className="er">{errors["confirm"]}</div>}
        <button className="btn" type="submit" disabled={busy} style={{ marginTop: 14, width: "100%" }}>
          {change.isPending ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
        </button>
      </form>
    );
  } else {
    body = (
      <>
        {done && (
          <div className="sm" role="status" style={{ color: "var(--g)", marginBottom: 10 }}>
            ✓ {done}
          </div>
        )}
        {status === "rejected" && (
          <div className="sm" style={{ color: "#b91c1c", marginBottom: 10 }}>
            Permintaan terakhir ditolak admin. Anda dapat mengajukan lagi.
          </div>
        )}
        <div className="m sm">
          Untuk keamanan, penggantian kata sandi memerlukan izin admin. Ajukan permintaan, lalu masukkan kata sandi
          baru setelah disetujui.
        </div>
        <label className="b sm" htmlFor="mentor-pw-reason" style={{ marginTop: 10, display: "block" }}>
          Alasan (opsional)
        </label>
        <textarea
          id="mentor-pw-reason"
          className="fi"
          rows={2}
          maxLength={REASON_MAX}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Contoh: lupa kata sandi lama"
        />
        <button
          className="btn out"
          type="button"
          disabled={busy}
          style={{ marginTop: 12, width: "100%" }}
          onClick={() => request.mutate()}
        >
          {request.isPending ? "Mengirim..." : "Minta Izin Ganti Kata Sandi"}
        </button>
      </>
    );
  }

  return (
    <div className="card" style={box}>
      <b>Kata Sandi</b>
      <div style={{ marginTop: 10 }}>{body}</div>
      {errors["form"] && (
        <div className="er" role="alert">
          {errors["form"]}
        </div>
      )}
    </div>
  );
}
