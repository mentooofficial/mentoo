import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Icon, mentorDisplayName } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";
import { adminPasswordRequestsKey, decidePasswordRequest, passwordErrorText } from "@/lib/mentor-password";

type Pending = { id: string; mentor_user_id: string; reason: string | null; requested_date: string };

// Admin side: approve or reject mentors' requests to change their password.
export function PasswordRequestsCard({
  mentors,
}: {
  mentors: readonly { id: string; full_name: string; email: string }[];
}) {
  const qc = useQueryClient();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const pending = useQuery({
    queryKey: adminPasswordRequestsKey,
    queryFn: async (): Promise<Pending[]> => {
      const { data, error } = await supabase
        .from("mentor_password_requests")
        .select("id, mentor_user_id, reason, requested_date")
        .eq("status", "pending")
        .order("requested_date", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const decide = useMutation({
    mutationFn: (v: { id: string; approve: boolean }) => decidePasswordRequest(v.id, v.approve),
    onSuccess: async (_r, v) => {
      setMessage({
        ok: true,
        text: v.approve
          ? "Permintaan disetujui. Mentor sekarang bisa memasukkan kata sandi baru."
          : "Permintaan ditolak.",
      });
      await qc.invalidateQueries({ queryKey: adminPasswordRequestsKey });
    },
    onError: (err) => setMessage({ ok: false, text: passwordErrorText(err) }),
  });

  const who = (id: string) => {
    const m = mentors.find((x) => x.id === id);
    return m ? { name: mentorDisplayName(m.full_name), email: m.email } : { name: "Mentor", email: "" };
  };

  const rows = pending.data ?? [];

  return (
    <div className="card" style={{ padding: 16, marginBottom: 22 }}>
      <div className="row" style={{ gap: 8 }}>
        <Icon name="user" />
        <b>Permintaan Ganti Kata Sandi</b>
        {rows.length > 0 && <span className="tag w">{rows.length} menunggu</span>}
      </div>

      {message && (
        <div className="sm" role="status" style={{ marginTop: 10, color: message.ok ? "#166534" : "#b91c1c" }}>
          {message.text}
        </div>
      )}

      {pending.isPending ? (
        <div className="m sm" style={{ marginTop: 10 }}>
          Memuat...
        </div>
      ) : pending.isError ? (
        <div className="er" role="alert">
          {passwordErrorText(pending.error)}
        </div>
      ) : rows.length === 0 ? (
        <div className="m sm" style={{ marginTop: 10 }}>
          Tidak ada permintaan yang menunggu.
        </div>
      ) : (
        rows.map((r) => {
          const w = who(r.mentor_user_id);
          const rowBusy = decide.isPending && decide.variables?.id === r.id;
          return (
            <div
              key={r.id}
              style={{ borderTop: "1px solid var(--l)", marginTop: 12, paddingTop: 12 }}
            >
              <b>{w.name}</b>
              {w.email && (
                <div className="m sm" style={{ overflowWrap: "anywhere" }}>
                  {w.email}
                </div>
              )}
              <div className="m sm">
                Diajukan {new Date(r.requested_date).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
              </div>
              {r.reason && <div className="sm" style={{ marginTop: 4, overflowWrap: "anywhere" }}>“{r.reason}”</div>}
              <div className="row" style={{ marginTop: 10 }}>
                <button
                  className="btn sm"
                  type="button"
                  disabled={rowBusy}
                  onClick={() => decide.mutate({ id: r.id, approve: true })}
                >
                  Setujui
                </button>
                <button
                  className="btn out sm"
                  type="button"
                  disabled={rowBusy}
                  onClick={() => decide.mutate({ id: r.id, approve: false })}
                >
                  Tolak
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
