import { Image } from "expo-image";
import { router } from "expo-router";
import { FlatList, Pressable, Text, View } from "react-native";

import { Appreciate, Avatar, Icon, Line, NavRow, NoHouse, Plate, SectionTitle, useTabBottom } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { tick } from "@/lib/haptics";
import { ago, availabilityLabel, firstName, monthYear, nearDay, soft } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { availabilityOf, scoped, toggleAppreciation } from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import type { Task, Thanks } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { display, useThemeColors } from "@/lib/theme";

type Entry = { key: string; at: number; task?: Task; thanks?: Thanks };

export default function House() {
  const { s, me, household, hid, now, today, admin, members } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();

  if (!household) return <NoHouse />;

  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const name = (id: string) => (id === me.id ? "You" : firstName(user(id).name));
  // What has been happening here lately: finished responsibilities and thank-yous, newest first.
  const lately: Entry[] = [
    ...scoped(s.tasks, hid)
      .filter((t) => t.doneAt)
      .map((t) => ({ key: t.id, at: t.doneAt ?? 0, task: t })),
    ...scoped(s.thanks, hid).map((k) => ({ key: k.id, at: k.at, thanks: k })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 8);

  const header = (
    <View>
      <Image source={require("../../../assets/door.jpg")} contentFit="cover" contentPosition="center" transition={200} style={{ width: "100%", height: 200 }} accessibilityLabel="The front door" />
      <View style={readable}>
        <View className="flex-row items-center gap-item px-margin pt-inset">
          <Plate number={household.number} size={52} />
          <View className="flex-1">
            <Text className="font-display-heavy text-[28px] leading-[34px] text-primary">{household.name}</Text>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">
              Home to {members.length} {members.length === 1 ? "person" : "people"} since {monthYear(household.createdAt)}
            </Text>
          </View>
        </View>

        <SectionTitle>Who lives here</SectionTitle>
        {members.map(({ user: u, membership }, i) => {
          const a = availabilityOf(membership, today);
          const isMe = u.id === me.id;
          return (
            <View key={u.id}>
              {i ? <Line inset={20 + 40 + 12} /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${u.name}${membership.role === "admin" ? ", admin" : ""}`}
                onPress={() => router.push({ pathname: "/member/[id]", params: { id: u.id } })}
                className="min-h-[64px] flex-row items-center gap-item px-margin active:bg-secondary"
              >
                <Avatar user={u} size={40} />
                <View className="flex-1">
                  <Text className="text-[17px] leading-[22px] text-foreground">{isMe ? `${u.name} (you)` : u.name}</Text>
                  <Text className="text-[13px] leading-[18px] text-label">
                    {a.level ? `${availabilityLabel[a.level]}${a.temporary && a.until ? ` until ${soft(nearDay(a.until, today))}` : ""}` : "Availability not set"}
                  </Text>
                </View>
                <Icon name="chevron.right" size={20} />
              </Pressable>
            </View>
          );
        })}
        <View className="flex-row px-margin pt-item">
          <Button variant="tinted" onPress={() => router.push({ pathname: "/add", params: { kind: "availability" } })}>
            Set your availability
          </Button>
        </View>

        <SectionTitle
          action={
            members.length > 1 ? (
              <Button variant="tinted" onPress={() => router.push({ pathname: "/add", params: { kind: "thanks" } })}>
                Say thanks
              </Button>
            ) : undefined
          }
        >
          Lately
        </SectionTitle>
      </View>
    </View>
  );

  const footer = (
    <View style={readable} className="pt-group">
      <NavRow icon="gearshape" label={admin ? "Household settings" : "Household details"} onPress={() => router.push("/admin")} />
      <Line inset={20 + 22 + 12} />
      <NavRow icon="person.circle" label="Your households" onPress={() => router.push("/households")} />
      <View className="items-center gap-inline px-margin pt-pause">
        <Text style={{ fontFamily: display.heavy, fontSize: 15, letterSpacing: 3, color: c.primary }}>HOMEBASE</Text>
        <Text className="text-center text-[13px] leading-[18px] text-label">Share the load. Keep the promises.</Text>
      </View>
    </View>
  );

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: bottom }}
      data={lately}
      keyExtractor={(e) => e.key}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      ListEmptyComponent={
        <View style={readable} className="px-margin">
          <Text className="text-[15px] leading-[21px] text-muted-foreground">What people get done, and the thanks they get for it, will show here.</Text>
        </View>
      }
      ItemSeparatorComponent={() => (
        <View style={readable}>
          <Line inset={20 + 36 + 12} />
        </View>
      )}
      renderItem={({ item }) => {
        if (item.task) {
          const t = item.task;
          const hearts = t.appreciatedBy ?? [];
          return (
            <View style={readable} className="min-h-[60px] flex-row items-center gap-item py-stack pl-margin pr-[8px]">
              <Avatar user={user(t.assigneeId)} />
              <View className="flex-1">
                <Text className="text-[17px] leading-[22px] text-foreground">
                  {name(t.assigneeId)} did “{t.title.toLowerCase()}”
                </Text>
                <Text className="text-[13px] leading-[18px] text-label">
                  {ago(item.at, now)}
                  {hearts.length ? `, appreciated by ${hearts.map((id) => name(id).replace("You", "you")).join(" and ")}` : ""}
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
          <View style={readable} className="flex-row gap-item px-margin py-item">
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
