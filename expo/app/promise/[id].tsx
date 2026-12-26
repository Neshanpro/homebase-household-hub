import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar, Eyebrow, Fact, Line, SectionTitle, Status, Timeline } from "@/components/hb/ui";
import { EmptyState } from "@/components/native";
import { firstName, longDate, shortDay } from "@/lib/homebase/format";
import { commitmentHistory } from "@/lib/homebase/history";
import { useHouse } from "@/lib/homebase/hooks";
import { commitmentState } from "@/lib/homebase/logic";
import { PROMISE_STATE } from "@/lib/homebase/offerText";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

/** One promise and everything recorded about it: requests for a new day and their answers, outcomes, disagreements. */
export default function PromiseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, me, household, hid, today } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();

  const p = s.commitments.find((x) => x.id === id && x.householdId === hid);
  const owner = p ? s.users.find((u) => u.id === p.userId) : undefined;
  if (!p || !owner || !household) {
    return (
      <View className="flex-1 bg-background">
        <EmptyState systemImage="checkmark.circle" title="This promise isn't here" description="It belongs to another household." action={{ label: "Go back", onPress: () => router.back() }} />
      </View>
    );
  }

  const name = (uid: string | undefined) => (uid === me.id ? "You" : firstName(s.users.find((u) => u.id === uid)?.name ?? "Someone"));
  const st = commitmentState(p, today);
  const history = commitmentHistory(p, name);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}>
      <View className="gap-item px-margin pt-inset">
        <Status tone={PROMISE_STATE[st].tone}>{PROMISE_STATE[st].label}</Status>
        <Text accessibilityRole="header" className="font-display-heavy text-[28px] leading-[34px] text-primary">
          {p.text}
        </Text>
        <View className="flex-row items-center gap-stack">
          <Avatar user={owner} size={28} />
          <Text className="flex-1 text-[15px] leading-[20px] text-foreground">{p.userId === me.id ? "Your promise to the house" : `${firstName(owner.name)}'s promise to the house`}</Text>
        </View>
        {st === "overdue" ? (
          <Text className="text-[15px] leading-[21px] text-muted-foreground">
            The day has passed, so it shows as overdue. It is only ever recorded as missed if {p.userId === me.id ? "you say" : `${firstName(owner.name)} says`} it didn't happen.
          </Text>
        ) : null}
      </View>

      <SectionTitle>The promise</SectionTitle>
      <Fact label="For">{longDate(p.due)}</Fact>
      {p.originalDue && p.originalDue !== p.due ? (
        <>
          <Line />
          <Fact label="First for" detail="Kept as first promised. The day changed by agreement.">{shortDay(p.originalDue)}</Fact>
        </>
      ) : null}
      {p.renegotiation ? (
        <>
          <Line />
          <Fact label="Asked for" detail="Not agreed yet, so the day above still stands.">{shortDay(p.renegotiation.due)}</Fact>
        </>
      ) : null}

      <SectionTitle>History</SectionTitle>
      <Eyebrow className="px-margin pb-item">Oldest first. Nothing here can be edited.</Eyebrow>
      <Timeline entries={history} />
    </ScrollView>
  );
}
