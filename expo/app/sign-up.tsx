import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { AuthScreen, Field, Notice, TextLink } from "@/components/hb/auth";
import { Text } from "@/components/hb/Text";
import { Check } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { auth } from "@/lib/auth";
import { type Errors, FAILURE, NAME_MAX, PASSWORD_MIN, signUpErrors } from "@/lib/auth/validate";

export default function SignUp() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const clear = (field: keyof Errors) => setErrors((e) => ({ ...e, [field]: undefined }));

  const submit = async () => {
    if (busy) return;
    const found = signUpErrors({ name, email, password, confirm, accepted });
    setErrors(found);
    setProblem("");
    if (Object.keys(found).length) return;
    setBusy(true);
    const r = await auth.signUp({ name, email, password });
    setBusy(false);
    if (r.ok) return router.replace(r.value.needsVerification ? "/verify-email" : "/sign-in");
    setProblem(r.reason === "invalid" ? "An account couldn't be made with those details. If you already have one, sign in instead." : FAILURE[r.reason]);
  };

  return (
    <AuthScreen title="Create account" lede="One account, wherever you live. You start with no household: you join one with its code or start your own.">
      {problem ? <Notice tone="problem">{problem}</Notice> : null}
      <Field
        label="Your name"
        value={name}
        onChangeText={(v) => {
          setName(v);
          clear("name");
        }}
        error={errors.name}
        hint="What the people you live with call you."
        maxLength={NAME_MAX}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
      />
      <Field
        label="Email"
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          clear("email");
        }}
        error={errors.email}
        hint="For signing in. The people you live with never see it."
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
          clear("password");
        }}
        error={errors.password}
        hint={`At least ${PASSWORD_MIN} characters.`}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
      />
      <Field
        label="Confirm password"
        secret
        value={confirm}
        onChangeText={(v) => {
          setConfirm(v);
          clear("confirm");
        }}
        error={errors.confirm}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
      />
      <View className="flex-row items-start gap-stack pb-inset">
        <Check
          done={accepted}
          label="I have read and accept the terms and the privacy policy"
          onPress={() => {
            setAccepted(!accepted);
            clear("accepted");
          }}
        />
        <View className="flex-1 pt-[10px]">
          <Text className="text-[15px] leading-[21px] text-foreground">I have read and accept the terms and the privacy policy.</Text>
          <Text className="mt-inline text-[13px] leading-[18px] text-label">Both will be linked here before accounts open. They aren't published yet.</Text>
          {errors.accepted ? (
            <Text accessibilityLiveRegion="polite" className="mt-inline text-[13px] leading-[18px] text-destructive">
              {errors.accepted}
            </Text>
          ) : null}
        </View>
      </View>
      <Button className="min-h-[52px]" disabled={busy} onPress={() => void submit()}>
        {busy ? "Creating your account…" : "Create account"}
      </Button>
      <TextLink onPress={() => router.replace("/sign-in")}>I already have an account</TextLink>
    </AuthScreen>
  );
}
