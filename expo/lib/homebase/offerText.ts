import type { Tone } from "@/components/hb/ui";

import type { OfferState } from "./logic";

/** One name and one mark per offer state, wherever an offer is shown. */
export const OFFER_STATE: Record<OfferState, { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "accent" },
  accepted: { label: "Accepted", tone: "neutral" },
  rewardDue: { label: "Reward outstanding", tone: "warning" },
  delivered: { label: "Reward given, to confirm", tone: "accent" },
  settled: { label: "Settled", tone: "success" },
  renegotiating: { label: "Change requested", tone: "accent" },
  disputed: { label: "Disputed", tone: "warning" },
};
