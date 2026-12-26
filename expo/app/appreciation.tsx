import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { openAdd } from "@/components/hb/actions";
import { Text } from "@/components/hb/Text";
import { Avatar, Icon, NoHouse } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { ago, firstName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { scoped } from "@/lib/homebase/logic";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

/** The thank-yous people here have given each other, newest first. Recognition, never a tally. */
export default function Appreciation() {
  const { s, me, household, hid, now, members } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  if (!household) return <NoHouse />;

  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const name = (id: string) => (id === me.id ? "You" : firstName(user(id).name));
  const thanks = scoped(s.thanks, hid).sort((a, b) => b.at - a.at);
  const sayThanks = members.length > 1 ? (
    <Button className="min-h-[52px]" onPress={() => openAdd("thanks")}>
      Say thanks
    </Button>
  ) : undefined;

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={[readable, { paddingHorizontal: 16, paddingBottom: insets.bottom + 32, gap: 12 }]}
      data={thanks}
      keyExtractor={(k) => k.id}
      ListHeaderComponent={sayThanks}
      ListEmptyComponent={<Text className="px-inline text-[15px] leading-[21px] text-muted-foreground">Thank-yous between the people who live here will show here.</Text>}
      renderItem={({ item: k }) => (
        <View className="flex-row gap-item rounded-card bg-peach p-inset">
          <Avatar user={user(k.fromId)} size={36} />
          <View className="flex-1 gap-inline">
            <Text className="text-[13px] font-bold leading-[18px] text-peach-foreground">
              {name(k.fromId)} to {name(k.toId).replace("You", "you")} · {ago(k.at, now)}
            </Text>
            <Text className="text-[17px] leading-[23px] text-peach-foreground">{k.message}</Text>
          </View>
          <Icon name="heart.fill" size={20} color={c.coralInk} />
        </View>
      )}
    />
  );
}
