'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { COLORS } from '@/lib/ui';

const MAX_LABEL = 60;

// Click-to-edit pair name. Pencil appears on hover; Enter saves, Escape cancels.
// The update is optimistic — the new name shows immediately and rolls back with
// a toast if the PATCH fails.
export default function EditablePairName({
  deploymentId,
  initialLabel,
  fallback,
  fontSize = 14,
  weight = 600,
}: {
  deploymentId: string;
  initialLabel: string | null;
  fallback: string;
  fontSize?: number;
  weight?: number;
}) {
  const router = useRouter();
  const [label, setLabel] = useState<string | null>(initialLabel);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialLabel ?? '');
  const [hover, setHover] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const initialRef = useRef(initialLabel);

  // Sync only when the server row's value actually changes (e.g. auto-refresh
  // brought a newer label). Firing on every render would clobber the optimistic
  // value in the window between save and the refreshed server prop arriving.
  useEffect(() => {
    if (initialLabel !== initialRef.current) {
      initialRef.current = initialLabel;
      setLabel(initialLabel);
    }
  }, [initialLabel]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const display = label ?? fallback;

  function startEdit() {
    setDraft(label ?? '');
    setEditing(true);
  }

  async function save() {
    const trimmed = draft.trim();
    if (trimmed.length === 0) {
      setToast('Pair name cannot be empty');
      return;
    }
    if (trimmed.length > MAX_LABEL) {
      setToast(`Max ${MAX_LABEL} characters`);
      return;
    }
    if (trimmed === (label ?? '')) {
      setEditing(false);
      return;
    }
    const previous = label;
    setLabel(trimmed); // optimistic
    setEditing(false);
    setBusy(true);
    try {
      const res = await fetch(`/api/deployments/${encodeURIComponent(deploymentId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pair_label: trimmed }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Rename failed');
      }
      router.refresh();
    } catch (err) {
      setLabel(previous); // roll back
      setToast(err instanceof Error ? err.message : 'Rename failed');
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        maxLength={MAX_LABEL}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save();
          else if (e.key === 'Escape') setEditing(false);
        }}
        onBlur={() => setEditing(false)}
        style={{
          fontSize,
          fontWeight: weight,
          color: COLORS.text,
          background: COLORS.bg,
          border: `1px solid ${COLORS.accent}`,
          borderRadius: 5,
          padding: '2px 6px',
          maxWidth: 260,
          outline: 'none',
        }}
      />
    );
  }

  return (
    <span
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, position: 'relative' }}
    >
      <span style={{ fontSize, fontWeight: weight, color: COLORS.text, opacity: busy ? 0.6 : 1 }}>
        {display}
      </span>
      <button
        type="button"
        onClick={startEdit}
        title="Rename pair"
        aria-label="Rename pair"
        style={{
          border: 'none',
          background: 'transparent',
          cursor: 'pointer',
          padding: 0,
          fontSize: 12,
          lineHeight: 1,
          color: COLORS.muted,
          opacity: hover ? 1 : 0,
          transition: 'opacity 0.12s',
        }}
      >
        ✎
      </button>
      {toast && (
        <span
          role="alert"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            whiteSpace: 'nowrap',
            zIndex: 20,
            fontSize: 12,
            fontWeight: 400,
            color: COLORS.neg,
            background: '#1a1010',
            border: `1px solid ${COLORS.neg}`,
            borderRadius: 6,
            padding: '5px 9px',
          }}
        >
          {toast}
        </span>
      )}
    </span>
  );
}
