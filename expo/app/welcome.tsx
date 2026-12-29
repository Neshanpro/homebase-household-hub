import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextLink } from "@/components/hb/auth";
import { Text } from "@/components/hb/Text";
import { Icon } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { enterDemo, useStatus } from "@/lib/homebase/store";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const { hasDemo } = useStatus();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const explore = async () => {
    if (busy) return;
    setBusy(true);
    setNote("");
    const saved = await enterDemo();
    setBusy(false);
    if (!saved) setNote("The demo opened, but couldn't be saved on this phone yet.");
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={[readable, { flexGrow: 1, justifyContent: "space-between", paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 20, gap: 32 }]}>
      <View className="gap-group">
        <View className="flex-row items-center gap-stack" accessible accessibilityLabel="Homebase">
          <Icon name="house" size={24} color={c.primary} />
          <Text className="font-display-heavy text-[17px] leading-[22px] text-primary" style={{ letterSpacing: 1.2 }}>
            HOMEBASE
          </Text>
        </View>
        <View className="gap-item pt-group">
          <Text accessibilityRole="header" className="font-display-heavy text-[32px] leading-[38px] text-foreground">
            Share the load. Keep the promises.
          </Text>
          <Text className="text-[17px] leading-[24px] text-muted-foreground">
            A calmer way for people sharing a home to organise responsibilities, make agreements and recognise each other's contributions.
          </Text>
        </View>
      </View>

      <View className="gap-stack">
        <Button className="min-h-[52px]" onPress={() => router.push("/sign-in")}>
          Sign in
        </Button>
        <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push("/sign-up")}>
          Create account
        </Button>
        <View className="mt-item gap-stack rounded-card bg-card p-inset">
          <Text className="text-[15px] font-semibold leading-[20px] text-foreground">Just looking?</Text>
          <Text className="text-[15px] leading-[21px] text-muted-foreground">
            {hasDemo
              ? "Your demo household is still saved on this phone, as you left it. It is example people and data, not an account."
              : "The demo is a made-up household with example people and data. It is kept on this phone only, and it is not an account."}
          </Text>
          <Button variant="quiet" className="min-h-[52px]" disabled={busy} accessibilityLabel="Explore demo" onPress={() => void explore()}>
            {busy ? "Opening the demo…" : "Explore demo"}
          </Button>
          {note ? (
            <Text accessibilityLiveRegion="polite" className="text-[13px] leading-[18px] text-destructive">
              {note}
            </Text>
          ) : null}
        </View>
        <TextLink onPress={() => router.push("/copies")}>Saved copies on this phone</TextLink>
      </View>
    </ScrollView>
  );
}
