import { router } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/hb/Text";
import { Avatar, Icon, Line, NoHouse } from "@/components/hb/ui";
import { monthYear } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

/** Who lives here. Each person opens their own page. */
export default function Members() {
  const { me, household, members } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  if (!household) return <NoHouse />;
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}
      data={members}
      keyExtractor={(m) => m.user.id}
      ItemSeparatorComponent={() => <Line inset={20 + 44 + 12} />}
      renderItem={({ item: { user, membership } }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${user.name}, ${membership.role}`}
          onPress={() => router.push({ pathname: "/member/[id]", params: { id: user.id } })}
          className="min-h-[72px] flex-row items-center gap-item px-margin active:bg-secondary"
        >
          <Avatar user={user} size={44} />
          <View className="flex-1">
            <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{user.id === me.id ? `${user.name} (you)` : user.name}</Text>
            <Text className="text-[13px] leading-[18px] text-label">
              {membership.role === "admin" ? "Admin" : "Member"} · here since {monthYear(membership.joinedAt)}
            </Text>
          </View>
          <Icon name="chevron.right" size={20} />
        </Pressable>
      )}
    />
  );
}
