import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { openAdd } from "@/components/hb/actions";
import { Text } from "@/components/hb/Text";
import { Icon } from "@/components/hb/ui";
import { EmptyState } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useHouse } from "@/lib/homebase/hooks";
import { scoped } from "@/lib/homebase/logic";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

/** One point of the agreement in full, and the way to propose a change to it. */
export default function ClauseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, hid } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();

  const agreement = s.agreements.find((a) => a.householdId === hid);
  const index = agreement?.clauses.findIndex((cl) => cl.id === id) ?? -1;
  const clause = index >= 0 ? agreement?.clauses[index] : undefined;
  if (!agreement || !clause) {
    return (
      <View className="flex-1 bg-background">
        <EmptyState systemImage="doc.text" title="This point isn't here" description="It may have been changed since." action={{ label: "Go back", onPress: () => router.back() }} />
      </View>
    );
  }
  const pending = scoped(s.proposals, hid).find((p) => p.status === "open" && p.clauseId === clause.id);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={[readable, { paddingHorizontal: 20, paddingBottom: insets.bottom + 32, gap: 16 }]}>
      <Text accessibilityRole="header" className="font-display-heavy text-[28px] leading-[34px] text-foreground">
        {index + 1}. {clause.title}
      </Text>
      <Text className="text-[13px] leading-[18px] text-label">Version {agreement.version}.0 of the household agreement</Text>
      <Text className="text-[17px] leading-[26px] text-foreground">{clause.body}</Text>
      {pending ? (
        <View className="flex-row items-center gap-stack">
          <Icon name="bubble.left" size={20} color={c.accent} />
          <Text className="flex-1 text-[15px] leading-[21px] text-foreground">A change to this point has been proposed and is waiting for answers.</Text>
        </View>
      ) : null}
      <Text className="text-[15px] leading-[21px] text-muted-foreground">The wording stays as it is until everyone else in the house approves a change. Then it becomes a new version, and this one is kept.</Text>
      {pending ? (
        <Button variant="tinted" onPress={() => router.push({ pathname: "/proposal/[id]", params: { id: pending.id } })}>
          See the proposal
        </Button>
      ) : (
        <Button className="min-h-[52px]" onPress={() => openAdd("clause", { id: clause.id })}>
          Propose a change
        </Button>
      )}
    </ScrollView>
  );
}
