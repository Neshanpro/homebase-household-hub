import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/hb/Text";
import { Appreciate, Avatar, Icon, Line, NoHouse } from "@/components/hb/ui";
import { tick } from "@/lib/haptics";
import { ago, firstName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { scoped, toggleAppreciation } from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import type { Task, Thanks } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

type Entry = { key: string; at: number; task?: Task; thanks?: Thanks };

/** What has been happening here lately: finished responsibilities and thank-yous, newest first. Nothing can be cleared. */
export default function Activity() {
  const { s, me, household, hid, now } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  if (!household) return <NoHouse />;

  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const name = (id: string) => (id === me.id ? "You" : firstName(user(id).name));
  const lately: Entry[] = [
    ...scoped(s.tasks, hid)
      .filter((t) => t.doneAt)
      .map((t) => ({ key: t.id, at: t.doneAt ?? 0, task: t })),
    ...scoped(s.thanks, hid).map((k) => ({ key: k.id, at: k.at, thanks: k })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 40);

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}
      data={lately}
      keyExtractor={(e) => e.key}
      ListEmptyComponent={
        <View className="px-margin">
          <Text className="text-[15px] leading-[21px] text-muted-foreground">What people get done, and the thanks they get for it, will show here.</Text>
        </View>
      }
      ItemSeparatorComponent={() => <Line inset={20 + 36 + 12} />}
      renderItem={({ item }) => {
        if (item.task) {
          const t = item.task;
          const hearts = t.appreciatedBy ?? [];
          return (
            <View className="min-h-[64px] flex-row items-center gap-item py-stack pl-margin pr-[8px]">
              <Avatar user={user(t.assigneeId)} />
              <View className="flex-1">
                <Text className="text-[17px] leading-[22px] text-foreground">
                  {name(t.assigneeId)} did “{t.title}”
                </Text>
                <Text className="text-[13px] leading-[18px] text-label">
                  {ago(item.at, now)}
                  {hearts.length ? ` · appreciated by ${hearts.map((id) => name(id).replace("You", "you")).join(" and ")}` : ""}
                </Text>
              </View>
              {t.assigneeId === me.id ? (
                <View className="w-[12px]" />
              ) : (
                <Appreciate
                  on={hearts.includes(me.id)}
                  label={`Appreciate ${name(t.assigneeId)} for ${t.title}`}
                  onPress={() => {
                    tick();
                    act((x) => toggleAppreciation(x, t.id, me.id));
                  }}
                />
              )}
            </View>
          );
        }
        const k = item.thanks!;
        return (
          <View className="flex-row gap-item px-margin py-item">
            <Avatar user={user(k.fromId)} />
            <View className="flex-1 gap-inline">
              <Text className="text-[17px] leading-[22px] text-foreground">
                {name(k.fromId)} thanked {name(k.toId).replace("You", "you")}
              </Text>
              <Text className="text-[15px] leading-[21px] text-foreground">{k.message}</Text>
              <Text className="text-[13px] leading-[18px] text-label">{ago(k.at, now)}</Text>
            </View>
            <View className="pt-[2px]">
              <Icon name="heart.fill" size={18} color={c.coralInk} />
            </View>
          </View>
        );
      }}
    />
  );
}
