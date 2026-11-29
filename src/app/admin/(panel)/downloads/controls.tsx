"use client";

import { useRef, useState, useTransition } from "react";
import type { ActionResult } from "../../actions";
import { addLinkAction, removeLinkAction } from "./actions";

export function AddLinkForm({ initial = "" }: { initial?: string }) {
  const [text, setText] = useState(initial);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLTextAreaElement>(null);

  const save = () =>
    start(async () => {
      const r = await addLinkAction(text, note);
      setResult(r);
      if (r.ok) {
        setText("");
        setNote("");
      }
    });

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setText(t);
    } catch {
      // المتصفح رفض القراية من الحافظة: نسيبه يلزق بإيده
      input.current?.focus();
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="glass-card flex flex-col gap-3 rounded-3xl p-5"
    >
      <label htmlFor="dl-url" className="font-semibold">
        رابط التلاوة
      </label>
      <div className="flex gap-2">
        <textarea
          id="dl-url"
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          dir="ltr"
          placeholder="https://www.facebook.com/… أو https://youtu.be/…"
          className="min-h-11 flex-1 resize-none rounded-2xl border border-line-strong bg-transparent px-4 py-3 text-sm"
        />
        <button type="button" onClick={paste} className="min-h-11 shrink-0 rounded-2xl border border-line-strong px-4 text-sm font-semibold text-gold-soft hover:border-gold/50">
          لزق
        </button>
      </div>
      <label htmlFor="dl-note" className="text-sm text-muted">
        ملاحظة (اختياري): السورة، الصلاة، التاريخ…
      </label>
      <input
        id="dl-note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="min-h-11 rounded-2xl border border-line-strong bg-transparent px-4 text-sm"
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending || !text.trim()}
          className="min-h-11 rounded-full bg-accent px-6 text-sm font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-40"
        >
          {pending ? "بيتحفظ…" : "احفظ للتحميل"}
        </button>
        {result && <span className={`text-sm ${result.ok ? "text-gold-soft" : "text-[#E5636B]"}`}>{result.message}</span>}
      </div>
    </form>
  );
}

export function CopyButton({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {}
      }}
      className="min-h-9 rounded-full border border-line-strong px-3 py-1.5 text-sm text-gold-soft hover:border-gold/50"
    >
      {done ? "اتنسخ ✓" : "انسخ"}
    </button>
  );
}

export function RemoveButton({ itemKey, label, primary }: { itemKey: string; label: string; primary?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <button
      type="button"
      disabled={pending}
      title={error || undefined}
      onClick={() =>
        start(async () => {
          const r = await removeLinkAction(itemKey);
          setError(r.ok ? "" : r.message);
        })
      }
      className={
        primary
          ? "min-h-9 rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-40"
          : "min-h-9 px-2 text-sm text-muted hover:text-text disabled:opacity-40"
      }
    >
      {pending ? "…" : error ? "فشل، جرّب تاني" : label}
    </button>
  );
}
