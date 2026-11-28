"use client";

import { useState } from "react";
import { tr } from "@/lib/i18n";
import { getSupabase } from "@/lib/supabase/client";
import { useSession } from "@/lib/store/session";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { useToast } from "../ui/Toast";

const REASONS = [
  "Sexual content",
  "Violent or dangerous",
  "Hate or harassment",
  "Child safety",
  "Spam or misleading",
  "Copyright or someone else's content",
  "Other",
];

/** Lets a signed-in viewer report a video or a comment for review. */
export function ReportDialog({ open, onClose, target }: { open: boolean; onClose: () => void; target: { videoId?: string; commentId?: string } }) {
  const { user, mode } = useSession();
  const toast = useToast();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    const sb = getSupabase();
    if (!sb || mode !== "supabase" || !user) return toast(tr("Sign in to report content."), { tone: "error" });
    if (!reason) return;
    setSending(true);
    const text = `${reason}${details.trim() ? `: ${details.trim()}` : ""}`.slice(0, 500);
    const { error } = await sb.from("reports").insert({ reporter_id: user.id, video_id: target.videoId ?? null, comment_id: target.commentId ?? null, reason: text });
    setSending(false);
    if (error && !/duplicate/i.test(error.message)) return toast(tr("Couldn't send the report. Try again."), { tone: "error" });
    toast(tr("Thanks. Our team will review it."));
    setReason(null);
    setDetails("");
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={target.commentId ? tr("Report comment") : tr("Report video")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tr("Cancel")}</Button>
          <Button onClick={send} disabled={!reason || sending}>{sending ? tr("Sending…") : tr("Report")}</Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-fog">{tr("What's wrong with it? Reports are private.")}</p>
      <div role="radiogroup" className="space-y-1">
        {REASONS.map((r) => (
          <label key={r} className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-graphite">
            <input type="radio" name="report-reason" checked={reason === r} onChange={() => setReason(r)} className="accent-[var(--color-volt)]" />
            <span className="text-sm">{tr(r)}</span>
          </label>
        ))}
      </div>
      <textarea
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        maxLength={400}
        rows={3}
        placeholder={tr("Add details (optional)")}
        className="mt-3 w-full resize-none rounded-xl border border-steel bg-charcoal px-3 py-2.5 text-sm outline-none focus:border-paper"
      />
    </Dialog>
  );
}
