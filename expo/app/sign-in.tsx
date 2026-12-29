import { router } from "expo-router";
import { useState } from "react";

import { AuthScreen, Field, Notice, TextLink } from "@/components/hb/auth";
import { Button } from "@/components/ui/Button";
import { auth, useAuth } from "@/lib/auth";
import { type Errors, FAILURE, signInErrors } from "@/lib/auth/validate";

export default function SignIn() {
  const { expired } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const submit = async () => {
    if (busy) return;
    const found = signInErrors({ email, password });
    setErrors(found);
    setProblem("");
    if (Object.keys(found).length) return;
    setBusy(true);
    const r = await auth.signIn(email, password);
    setBusy(false);
    // Signed in: the app moves on by itself once the session says so. Nothing is claimed here.
    if (r.ok) return;
    if (r.reason === "unverified") return router.push("/verify-email");
    setProblem(r.reason === "invalid" ? "That email and password don't match an account." : FAILURE[r.reason]);
  };

  return (
    <AuthScreen title="Sign in">
      {expired ? <Notice>You were signed out because your session ended. Sign in again to carry on.</Notice> : null}
      {problem ? <Notice tone="problem">{problem}</Notice> : null}
      <Field
        label="Email"
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          setErrors({ ...errors, email: undefined });
        }}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
      />
      <Field
        label="Password"
        secret
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          setErrors({ ...errors, password: undefined });
        }}
        error={errors.password}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
      <Button className="min-h-[52px]" disabled={busy} onPress={() => void submit()}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
      <TextLink onPress={() => router.push("/forgot-password")}>Forgot your password?</TextLink>
      <TextLink onPress={() => router.replace("/sign-up")}>Create an account instead</TextLink>
    </AuthScreen>
  );
}
