"use client";

import { useState } from "react";
import { Ban, X, Loader2 } from "lucide-react";
import { markComplaintAsSpamAction } from "../actions";

interface MarkSpamModalProps {
  complaintId: string;
  isOpen: boolean;
  onClose: () => void;
  onMarked?: () => void;
}

export default function MarkSpamModal({
  complaintId,
  isOpen,
  onClose,
  onMarked
}: MarkSpamModalProps) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErrorMsg("Please provide a reason for classifying as spam.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await markComplaintAsSpamAction({
        complaintId,
        reason: reason.trim()
      });

      if (!res.success) {
        setErrorMsg(res.error || "Failed to mark complaint as spam.");
        setSubmitting(false);
        return;
      }

      setReason("");
      if (onMarked) onMarked();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "An unexpected error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-100/60 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              <Ban className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Mark Complaint as Spam
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Complaint #{complaintId.substring(0, 8)}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={submitting}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-400 font-medium">
              {errorMsg}
            </div>
          )}

          <p className="text-xs text-slate-600 dark:text-slate-400">
            Marking as spam removes this ticket from active campus maintenance queues and Campus Health defect counts. The ticket will remain in audit history.
          </p>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Reason for Spam Classification <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Duplicate test submission / non-campus content."
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-500"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !reason.trim()}
              className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 text-sm font-semibold flex items-center gap-2 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <span>Confirm Spam</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
