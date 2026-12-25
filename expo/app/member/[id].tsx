import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar, Line, SectionTitle } from "@/components/hb/ui";
import { EmptyState, Meter } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { ago, firstName, houseLabel, monthYear } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { activeMembership, balance, commitmentState, record, scoped } from "@/lib/homebase/logic";
import { readable } from "@/lib/layout";
import { display, useThemeColors } from "@/lib/theme";

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-h-[48px] flex-row items-center px-margin">
      <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{label}</Text>
      <Text className="text-[17px] leading-[22px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
    </View>
  );
}

export default function Member() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, me, household, hid, today, now } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();

  const person = s.users.find((u) => u.id === id);
  // A profile only ever shows what this person did in the household you are looking at.
  const membership = person && household ? activeMembership(s, person.id, hid) : undefined;
  if (!person || !household || !membership) {
    return (
      <View className="flex-1 bg-background">
        <EmptyState title="Not in this household" description="You can only see the people you share a home with." action={{ label: "Go back", onPress: () => router.back() }} />
      </View>
    );
  }

  const isMe = person.id === me.id;
  const r = record(scoped(s.tasks, hid), person.id, today);
  const promises = scoped(s.commitments, hid).filter((p) => p.userId === person.id);
  const settled = promises.filter((p) => commitmentState(p, today) !== "open");
  const kept = settled.filter((p) => p.keptAt).length;
  const thanks = scoped(s.thanks, hid)
    .filter((k) => k.toId === person.id)
    .sort((a, b) => b.at - a.at)
    .slice(0, 5);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}
    >
      <View className="items-center gap-stack px-margin pt-inset">
        <Avatar user={person} size={96} />
        <Text accessibilityRole="header" className="mt-stack text-center font-display-heavy text-[28px] leading-[34px] text-foreground">
          {person.name}
        </Text>
        <Text className="text-center text-[17px] leading-[24px] text-foreground">{person.about}</Text>
        <Text className="text-center text-[13px] leading-[18px] text-muted-foreground">
          {isMe ? "This is you · on" : "On"} HOMEBASE since {monthYear(person.since)}
        </Text>
      </View>

      <SectionTitle>{`At ${houseLabel(household)}`}</SectionTitle>
      <Fact label="Role" value={membership.role === "admin" ? "Admin" : "Member"} />
      <Line />
      <Fact label="Living here since" value={monthYear(membership.joinedAt)} />
      <Line />
      <View className="gap-stack px-margin py-item">
        <View className="flex-row items-baseline">
          <Text className="flex-1 text-[17px] leading-[22px] text-foreground">Responsibilities done</Text>
          <Text style={{ fontFamily: display.bold, fontSize: 17, color: c.foreground, fontVariant: ["tabular-nums"] }}>
            {r.done} of {r.done + r.missed}
          </Text>
        </View>
        <Meter bare kind="capacity" label="Responsibilities done, last four weeks" value={r.done} max={Math.max(1, r.done + r.missed)} valueText={`${r.done} of ${r.done + r.missed}`} />
        <Text className="text-[13px] leading-[18px] text-muted-foreground">Last four weeks</Text>
      </View>
      <Line />
      <Fact label="Promises kept" value={settled.length ? `${kept} of ${settled.length}` : "None due yet"} />
      <Line />
      <Fact label="Points" value={String(balance(s, hid, person.id))} />

      <SectionTitle
        action={
          isMe ? undefined : (
            <Button variant="tinted" onPress={() => router.push({ pathname: "/add", params: { kind: "thanks", to: person.id } })}>
              Say thanks
            </Button>
          )
        }
      >
        Thanked for
      </SectionTitle>
      {thanks.length === 0 ? (
        <Text className="px-margin text-[15px] leading-[20px] text-muted-foreground">
          Nothing yet{isMe ? "." : `. Be the first to thank ${firstName(person.name)}.`}
        </Text>
      ) : (
        thanks.map((k, i) => {
          const from = s.users.find((u) => u.id === k.fromId)!;
          return (
            <View key={k.id}>
              {i ? <Line inset={20 + 36 + 12} /> : null}
              <View className="flex-row gap-item px-margin py-item">
                <Avatar user={from} />
                <View className="flex-1 gap-inline">
                  <Text className="text-[17px] leading-[22px] text-foreground">{k.message}</Text>
                  <Text className="text-[13px] leading-[18px] text-muted-foreground">
                    {from.id === me.id ? "You" : firstName(from.name)} · {ago(k.at, now)}
                  </Text>
                </View>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}
