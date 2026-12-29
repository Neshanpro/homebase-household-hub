import { useState } from "react";

import { AuthScreen, Field, Notice } from "@/components/hb/auth";
import { Button } from "@/components/ui/Button";
import { auth } from "@/lib/auth";
import { emailError, FAILURE } from "@/lib/auth/validate";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (busy) return;
    const found = emailError(email);
    setError(found);
    setProblem("");
    setSent(false);
    if (found) return;
    setBusy(true);
    const r = await auth.requestPasswordReset(email);
    setBusy(false);
    if (r.ok) setSent(true);
    else setProblem(r.reason === "invalid" ? "That email address couldn't be used. Check it and try again." : FAILURE[r.reason]);
  };

  return (
    <AuthScreen title="Reset your password" lede="Enter the email you signed up with and we'll send a link to choose a new password.">
      {sent ? <Notice>If an account uses that email address, a link to choose a new password is on its way.</Notice> : null}
      {problem ? <Notice tone="problem">{problem}</Notice> : null}
      <Field
        label="Email"
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          setError(undefined);
        }}
        error={error}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
      <Button className="min-h-[52px]" disabled={busy} onPress={() => void submit()}>
        {busy ? "Sending…" : "Send reset link"}
      </Button>
    </AuthScreen>
  );
}
