import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/hb/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar, Icon, Line, Plate, SectionTitle } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { tick } from "@/lib/haptics";
import { houseLabel, monthYear } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { householdsOf, leaveHousehold, pastHouseholdsOf, switchHousehold } from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

export default function Households() {
  const { s, me } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();

  const current = householdsOf(s, me.id);
  const past = pastHouseholdsOf(s, me.id);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}
    >
      <View className="flex-row items-center gap-item px-margin pt-inset">
        <Avatar user={me} size={56} />
        <View className="flex-1">
          <Text className="font-display-heavy text-[28px] leading-[34px] text-primary">{me.name}</Text>
          <Text className="text-[15px] leading-[20px] text-muted-foreground">One account since {monthYear(me.since)}, wherever you live</Text>
        </View>
      </View>

      <SectionTitle>Living at</SectionTitle>
      {current.length === 0 ? (
        <Text className="px-margin text-[15px] leading-[20px] text-muted-foreground">Nowhere right now. Join a home with its code, or start one.</Text>
      ) : null}
      {current.map(({ household, membership }, i) => {
        const on = household.id === s.activeHouseholdId;
        return (
          <View key={household.id}>
            {i ? <Line inset={20 + 44 + 12} /> : null}
            <View className="flex-row items-center pr-[8px]">
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${houseLabel(household)}, ${membership.role}`}
                onPress={() => {
                  if (on) return;
                  tick();
                  act((x) => switchHousehold(x, household.id));
                  toast.show({ message: `Now looking at ${houseLabel(household)}` });
                }}
                className="min-h-[72px] flex-1 flex-row items-center gap-item pl-margin active:bg-secondary"
              >
                <Plate number={household.number} size={44} />
                <View className="flex-1">
                  <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{household.name}</Text>
                  <Text className="text-[13px] leading-[18px] text-label">
                    {membership.role === "admin" ? "Admin" : "Member"} since {monthYear(membership.joinedAt)}
                  </Text>
                </View>
                {on ? <Icon name="checkmark.circle.fill" size={24} color={c.primary} /> : null}
              </Pressable>
              <Button
                variant="ghost"
                accessibilityLabel={`Leave ${houseLabel(household)}`}
                onPress={() => {
                  const { undo } = act((x) => leaveHousehold(x, household.id, me.id, Date.now()));
                  toast.show({ message: `You left ${houseLabel(household)}`, action: { label: "Undo", onPress: undo } });
                }}
              >
                Leave
              </Button>
            </View>
          </View>
        );
      })}

      <View className="gap-stack px-margin pt-inset">
        <Button className="min-h-[52px]" onPress={() => router.push({ pathname: "/add", params: { kind: "join" } })}>
          Join with a code
        </Button>
        <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/add", params: { kind: "household" } })}>
          Start a household
        </Button>
      </View>

      {past.length > 0 ? (
        <>
          <SectionTitle>Lived at before</SectionTitle>
          {past.map(({ household, membership }, i) => (
            <View key={membership.id}>
              {i ? <Line inset={20 + 44 + 12} /> : null}
              <View className="min-h-[64px] flex-row items-center gap-item px-margin" style={{ opacity: 0.75 }}>
                <Plate number={household.number} size={44} />
                <View className="flex-1">
                  <Text className="text-[17px] leading-[22px] text-foreground">{household.name}</Text>
                  <Text className="text-[13px] leading-[18px] text-label">
                    {monthYear(membership.joinedAt)} to {monthYear(membership.leftAt ?? membership.joinedAt)}
                  </Text>
                </View>
              </View>
            </View>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}
