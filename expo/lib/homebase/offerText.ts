import type { Tone } from "@/components/hb/ui";

import type { CommitmentState, OfferState } from "./logic";

/** One name and one mark per offer state, wherever an offer is shown. */
export const OFFER_STATE: Record<OfferState, { label: string; tone: Tone }> = {
  closed: { label: "Closed", tone: "neutral" },
  open: { label: "Open", tone: "accent" },
  accepted: { label: "Accepted", tone: "neutral" },
  rewardDue: { label: "Reward outstanding", tone: "warning" },
  delivered: { label: "Reward given, to confirm", tone: "accent" },
  settled: { label: "Settled", tone: "success" },
  renegotiating: { label: "Change requested", tone: "accent" },
  disputed: { label: "Disputed", tone: "warning" },
};

/** One name and one mark per promise state. Overdue comes from the date alone; missed is only ever recorded. */
export const PROMISE_STATE: Record<CommitmentState, { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "neutral" },
  kept: { label: "Kept", tone: "success" },
  overdue: { label: "Overdue", tone: "warning" },
  renegotiation: { label: "New day requested", tone: "accent" },
  renegotiated: { label: "Renegotiated", tone: "neutral" },
  missed: { label: "Missed", tone: "neutral" },
  disputed: { label: "Disputed", tone: "warning" },
};
