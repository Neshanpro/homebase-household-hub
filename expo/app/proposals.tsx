import { router } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { openAdd } from "@/components/hb/actions";
import { Text } from "@/components/hb/Text";
import { Avatar, Icon, NoHouse, Status } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { firstName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { scoped } from "@/lib/homebase/logic";
import { readable } from "@/lib/layout";
import { useDepth, useThemeColors } from "@/lib/theme";

/** The proposals that are still open: each waits for every other member's answer. */
export default function Proposals() {
  const { s, me, household, hid, members } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const depth = useDepth();

  if (!household) return <NoHouse />;

  const open = scoped(s.proposals, hid)
    .filter((p) => p.status === "open")
    .sort((a, b) => b.createdAt - a.createdAt);
  const others = members.length - 1;

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={[readable, { paddingTop: 4, paddingBottom: insets.bottom + 32, gap: 12 }]}
      data={open}
      keyExtractor={(p) => p.id}
      ListHeaderComponent={<Text className="px-margin text-[15px] leading-[21px] text-muted-foreground">A proposal joins the agreement only when everyone else has approved it. One "don't approve" closes it.</Text>}
      ListEmptyComponent={
        <View className="items-start gap-item px-margin">
          <Text className="text-[15px] leading-[21px] text-muted-foreground">Nothing is proposed right now.</Text>
          <Button variant="tinted" onPress={() => openAdd("clause")}>
            Propose a change
          </Button>
        </View>
      }
      renderItem={({ item: p }) => {
        const from = s.users.find((u) => u.id === p.fromId)!;
        const mine = p.fromId === me.id;
        const approved = p.votes.filter((v) => v.approve).length;
        const waitingOnMe = !mine && !p.votes.some((v) => v.userId === me.id);
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Proposal: ${p.title}`}
            onPress={() => router.push({ pathname: "/proposal/[id]", params: { id: p.id } })}
            className="mx-inset flex-row gap-item rounded-card bg-card p-inset active:opacity-70"
            style={depth}
          >
            <Avatar user={from} size={36} />
            <View className="flex-1 gap-inline">
              <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{p.title}</Text>
              <Text numberOfLines={2} className="text-[15px] leading-[21px] text-muted-foreground">
                {p.body}
              </Text>
              <Text className="text-[13px] leading-[18px] text-label">
                {mine ? "You propose" : `${firstName(from.name)} proposes`} {p.clauseId ? "a change" : "an addition"} · {approved} of {others} approved
              </Text>
              {waitingOnMe ? <Status tone="coral">Waiting for your answer</Status> : null}
            </View>
            <View className="justify-center">
              <Icon name="chevron.right" size={20} />
            </View>
          </Pressable>
        );
      }}
    />
  );
}
