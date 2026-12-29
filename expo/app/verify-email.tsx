import { router } from "expo-router";
import { useState } from "react";

import { AuthScreen, Notice, TextLink } from "@/components/hb/auth";
import { Button } from "@/components/ui/Button";
import { auth, useAuth } from "@/lib/auth";
import { FAILURE } from "@/lib/auth/validate";

export default function VerifyEmail() {
  const { pendingEmail } = useAuth();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; problem: boolean } | null>(null);

  // Only a sign-up the account service accepted puts an address here. Without one, nothing was sent.
  if (!pendingEmail) {
    return (
      <AuthScreen title="Nothing to verify" lede="No sign-up is waiting for an email to be verified on this phone.">
        <Button className="min-h-[52px]" onPress={() => router.replace("/sign-up")}>
          Create account
        </Button>
        <TextLink onPress={() => router.replace("/sign-in")}>Sign in</TextLink>
      </AuthScreen>
    );
  }

  const resend = async () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    const r = await auth.resendVerification();
    setBusy(false);
    setNote(r.ok ? { text: `Sent again to ${pendingEmail}.`, problem: false } : { text: FAILURE[r.reason], problem: true });
  };

  return (
    <AuthScreen title="Check your email" lede={`We sent a link to ${pendingEmail}. Open it to verify your address, then come back and sign in.`}>
      {note ? <Notice tone={note.problem ? "problem" : "plain"}>{note.text}</Notice> : null}
      <Button className="min-h-[52px]" onPress={() => router.replace("/sign-in")}>
        I've verified. Sign in
      </Button>
      <Button variant="tinted" className="mt-stack min-h-[52px]" disabled={busy} onPress={() => void resend()}>
        {busy ? "Sending…" : "Send the link again"}
      </Button>
    </AuthScreen>
  );
}
