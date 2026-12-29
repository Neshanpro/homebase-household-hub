import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, type TextInputProps, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { readable } from "@/lib/layout";
import { keyboardScrollProps } from "@/lib/motion";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { Text } from "./Text";
import { Icon } from "./ui";

/** The frame every account screen shares: a back arrow, a large title, and a form that stays clear of the keyboard. */
export function AuthScreen({ title, lede, children, back = true }: { title: string; lede?: string; children: ReactNode; back?: boolean }) {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView {...keyboardScrollProps} contentContainerStyle={[readable, { paddingTop: insets.top, paddingBottom: insets.bottom + 32 }]}>
        <View className="h-[48px] flex-row items-center px-[8px]">
          {back ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/welcome"))}
              className="h-[44px] w-[44px] items-center justify-center active:opacity-60"
            >
              <Icon name="arrow.left" size={24} color={c.foreground} />
            </Pressable>
          ) : null}
        </View>
        <View className="gap-stack px-margin pb-inset">
          <Text accessibilityRole="header" className="font-display-heavy text-[28px] leading-[34px] text-foreground">
            {title}
          </Text>
          {lede ? <Text className="text-[15px] leading-[21px] text-muted-foreground">{lede}</Text> : null}
        </View>
        <View className="px-margin">{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

interface FieldProps extends Omit<TextInputProps, "onChange"> {
  label: string;
  error?: string;
  /** A password: hidden as typed, with a Show or Hide control. */
  secret?: boolean;
  hint?: string;
}

export function Field({ label, error, secret, hint, className, ...props }: FieldProps) {
  const [shown, setShown] = useState(false);
  return (
    <View className="pb-inset">
      <Text className="mb-stack text-[15px] font-semibold leading-[20px] text-foreground">{label}</Text>
      <View className="flex-row items-center gap-stack">
        <Input
          accessibilityLabel={label}
          aria-invalid={Boolean(error)}
          secureTextEntry={secret && !shown}
          autoCapitalize={secret ? "none" : props.autoCapitalize}
          autoCorrect={secret ? false : props.autoCorrect}
          className={cn("flex-1 text-[17px]", error && "border-destructive", className)}
          {...props}
        />
        {secret ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${shown ? "Hide" : "Show"} ${label.toLowerCase()}`}
            onPress={() => setShown(!shown)}
            className="min-h-[48px] min-w-[56px] items-center justify-center rounded-control active:bg-secondary"
          >
            <Text className="text-[15px] font-semibold text-primary">{shown ? "Hide" : "Show"}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" className="mt-stack text-[13px] leading-[18px] text-destructive">
          {error}
        </Text>
      ) : hint ? (
        <Text className="mt-stack text-[13px] leading-[18px] text-label">{hint}</Text>
      ) : null}
    </View>
  );
}

/** What happened to a request: a plain sentence on a quiet surface. Never a success unless the service said so. */
export function Notice({ children, tone = "plain" }: { children: string; tone?: "plain" | "problem" }) {
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" className={cn("mb-inset rounded-card p-inset", tone === "problem" ? "bg-destructive/10" : "bg-secondary")}>
      <Text className="text-[15px] leading-[21px] text-foreground">{children}</Text>
    </View>
  );
}

/** A link in running text or under a form. */
export function TextLink({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} className="min-h-[44px] items-center justify-center self-center px-item active:opacity-60">
      <Text className="text-[15px] font-semibold text-primary">{children}</Text>
    </Pressable>
  );
}
