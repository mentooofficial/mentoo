import { useId, useMemo, useState, type KeyboardEvent } from "react";

import { useUniversities } from "@/lib/universities";

type Option = { label: string; custom: boolean };

const MAX_SHOWN = 8;

// Pilihan perguruan tinggi: ketik untuk mencari, lalu pilih dari daftar.
// Nama yang tidak ada di daftar tetap bisa dipakai lewat opsi "Gunakan ...".
export function UniversityPicker({
  id,
  value,
  onChange,
  error,
  maxLength,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  error?: string | undefined;
  maxLength: number;
  placeholder: string;
}) {
  const listId = useId();
  const { data, isPending } = useUniversities();
  const list = data ?? [];
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const options = useMemo<Option[]>(() => {
    const needle = value.trim().toLowerCase();
    const found = (needle ? list.filter((n) => n.toLowerCase().includes(needle)) : list).slice(
      0,
      MAX_SHOWN,
    );
    const rows: Option[] = found.map((label) => ({ label, custom: false }));
    const exact = list.some((n) => n.toLowerCase() === needle);
    if (needle && !exact) rows.push({ label: value.trim(), custom: true });
    return rows;
  }, [list, value]);

  function pick(option: Option | undefined) {
    if (!option) return;
    onChange(option.label.slice(0, maxLength));
    setOpen(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(options.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && options.length > 0) {
      e.preventDefault();
      pick(options[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <>
      <div className="cb">
      <input
        id={id}
        className="fi"
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          onChange(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul className="cb-list" id={listId} role="listbox">
          {isPending && <li className="cb-note">Memuat daftar perguruan tinggi…</li>}
          {!isPending && options.length === 0 && (
            <li className="cb-note">Ketik nama perguruan tinggi untuk mencari.</li>
          )}
          {options.map((o, i) => (
            <li
              key={`${o.custom ? "c" : "l"}-${o.label}`}
              role="option"
              aria-selected={i === active}
              className={`cb-opt${i === active ? " on" : ""}`}
              // mousedown (bukan click) supaya input tidak kehilangan fokus lebih dulu
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              onMouseEnter={() => setActive(i)}
            >
              {o.custom ? (
                <>
                  Gunakan “<b>{o.label}</b>” (tidak ada di daftar)
                </>
              ) : (
                o.label
              )}
            </li>
          ))}
        </ul>
      )}
      </div>
      <div className="m sm" style={{ marginTop: 6 }}>
        Pilih dari daftar perguruan tinggi Indonesia.
      </div>
    </>
  );
}
