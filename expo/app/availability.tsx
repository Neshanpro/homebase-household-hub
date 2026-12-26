import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { openAdd } from "@/components/hb/actions";
import { Text } from "@/components/hb/Text";
import { Avatar, Line, NoHouse } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { availabilityLabel, firstName, nearDay, soft } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { availabilityCounts, availabilityOf } from "@/lib/homebase/logic";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

/** How much room each person has just now. A level only, set by each person for themselves: never a score. */
export default function AvailabilityScreen() {
  const { s, me, household, hid, today, members } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  if (!household) return <NoHouse />;
  const a = availabilityCounts(s, hid, today);
  const parts = [a.usual ? `${a.usual} usual` : "", a.more ? `${a.more} more` : "", a.limited ? `${a.limited} limited` : ""].filter(Boolean);
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}
      data={members}
      keyExtractor={(m) => m.user.id}
      ListHeaderComponent={
        <View className="gap-stack px-margin pb-item">
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{parts.length ? `Today: ${parts.join(" · ")}` : "Nobody has said yet"}</Text>
          <Text className="text-[15px] leading-[21px] text-muted-foreground">Each person sets their own level, to help share things out fairly. There's nothing to explain.</Text>
        </View>
      }
      ItemSeparatorComponent={() => <Line inset={20 + 40 + 12} />}
      ListFooterComponent={
        <View className="px-margin pt-inset">
          <Button className="min-h-[52px]" onPress={() => openAdd("availability")}>
            Set your availability
          </Button>
        </View>
      }
      renderItem={({ item: { user, membership } }) => {
        const now = availabilityOf(membership, today);
        return (
          <View className="min-h-[64px] flex-row items-center gap-item px-margin">
            <Avatar user={user} size={40} />
            <View className="flex-1">
              <Text className="text-[17px] leading-[22px] text-foreground">{user.id === me.id ? "You" : firstName(user.name)}</Text>
              <Text className="text-[13px] leading-[18px] text-label">
                {now.level ? `${availabilityLabel[now.level]}${now.temporary && now.until ? ` until ${soft(nearDay(now.until, today))}` : ""}` : "Not set"}
              </Text>
            </View>
          </View>
        );
      }}
    />
  );
}
