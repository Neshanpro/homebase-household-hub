import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/hb/Text";
import { Button } from "@/components/ui/Button";

import { confirm } from "./Confirm";
import { Copies } from "./Copies";
import { enterDemo, resetDemo, retryLoad, retrySave, useStatus } from "@/lib/homebase/store";

/**
 * Shown over the app while saved data is being read, when it could not be read, when nothing is saved yet, and
 * when a change could not be saved. It only ever says a safety copy exists when one was written and read back.
 */
export function Recovery() {
  const { storage, mode, saving, problem, hasDemo } = useStatus();
  const insets = useSafeAreaInsets();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (storage === "ready" && mode === "demo") {
    if (saving !== "error") return null;
    return (
      <View accessibilityLiveRegion="polite" className="absolute left-margin right-margin flex-row items-center gap-item rounded-card bg-card p-inset" style={{ top: insets.top + 8 }}>
        <Text className="flex-1 text-[15px] leading-[20px] text-foreground">Your last change isn't saved on this phone yet.</Text>
        <Button variant="tinted" onPress={() => void retrySave()}>
          Try again
        </Button>
      </View>
    );
  }

  const run = (work: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    setNote("");
    void work().then((message) => {
      setNote(message);
      setBusy(false);
    });
  };
  const startDemo = () =>
    run(async () => {
      if (storage === "ready") return (await enterDemo()) ? "" : "The demo is open, but couldn't be saved on this phone.";
      const ok = await confirm({
        title: "Start the demo again?",
        body: problem?.copy
          ? "The demo starts again from fresh examples. The data that couldn't be opened stays where it is, and the checked safety copy of it is kept."
          : "The demo starts again from fresh examples, but only if a safety copy of what is saved can be made and checked first. If it can't, nothing is changed.",
        confirm: "Start again",
        destructive: true,
      });
      if (!ok) return "";
      const r = await resetDemo();
      return r === "done" ? "" : r === "noCopy" ? "Nothing was changed: a safety copy of what is saved couldn't be made first." : "The demo is open, but couldn't be saved on this phone.";
    });

  const title =
    storage === "loading" ? "Opening what's saved on this phone…" : storage === "unavailable" ? "This phone's storage didn't answer." : storage === "unreadable" ? "We couldn't open what's saved on this phone." : "HOMEBASE";
  const body =
    storage === "loading"
      ? ""
      : storage === "unavailable"
        ? "Nothing has been changed or written. We don't know yet what is saved, so nothing can be started over it."
        : storage === "unreadable"
          ? problem?.copy
            ? "Nothing has been deleted. The saved data is still where it was, and a safety copy of it was made and checked."
            : "Nothing has been deleted. The saved data is still where it was. A safety copy could not be made, so it will not be replaced."
          : hasDemo
            ? "Accounts aren't available in this version. Your demo is still saved on this phone."
            : "Accounts aren't available in this version. You can look around with a demo household: example people and data, kept on this phone only.";

  return (
    <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]} className="justify-between bg-background px-margin">
      <View className="gap-item">
        <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px] text-foreground">
          {title}
        </Text>
        {body ? <Text className="text-[17px] leading-[24px] text-foreground">{body}</Text> : null}
        {note ? (
          <Text accessibilityLiveRegion="polite" className="text-[15px] leading-[21px] text-destructive">
            {note}
          </Text>
        ) : null}
      </View>
      {storage === "unreadable" ? (
        <ScrollView className="my-item flex-1" contentContainerStyle={{ gap: 12 }}>
          <Text className="text-[15px] font-semibold leading-[20px] text-foreground">Other copies on this phone</Text>
          <Copies />
        </ScrollView>
      ) : null}
      {storage === "loading" ? null : (
        <View className="gap-stack">
          {storage === "ready" ? null : (
            <Button className="min-h-[52px]" onPress={retryLoad}>
              Try again
            </Button>
          )}
          {storage === "unavailable" ? null : (
            <Button variant={storage === "ready" ? "default" : "tinted"} className="min-h-[52px]" disabled={busy} onPress={startDemo}>
              {storage === "ready" ? "Explore demo" : "Start the demo again (safety copy first)"}
            </Button>
          )}
        </View>
      )}
    </View>
  );
}
