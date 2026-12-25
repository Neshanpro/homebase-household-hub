import { Image } from "expo-image";
import { router } from "expo-router";
import { FlatList, Pressable, ScrollView, Text, View } from "react-native";

import { Avatar, Line, NavRow, NoHouse, Plate, SectionTitle, useTabBottom } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { ago, firstName, monthYear } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { scoped } from "@/lib/homebase/logic";
import { readable } from "@/lib/layout";
import { display, useThemeColors } from "@/lib/theme";

export default function House() {
  const { s, me, household, hid, now, admin, members } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();

  if (!household) return <NoHouse />;

  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const thanks = scoped(s.thanks, hid).sort((a, b) => b.at - a.at);
  const sayThanks = () => router.push({ pathname: "/add", params: { kind: "thanks" } });

  const header = (
    <View>
      <Image source={require("../../../assets/door.jpg")} contentFit="cover" contentPosition="center" transition={200} style={{ width: "100%", height: 200 }} accessibilityLabel="A green front door" />
      <View style={readable}>
        <View className="flex-row items-center gap-item px-margin pt-inset">
          <Plate number={household.number} size={56} />
          <View className="flex-1">
            <Text className="font-display-heavy text-[28px] leading-[34px] text-foreground">{household.name}</Text>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">
              {members.length} {members.length === 1 ? "person" : "people"} · since {monthYear(household.createdAt)}
            </Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 16 }}>
          {members.map(({ user: u, membership }) => (
            <Pressable
              key={u.id}
              accessibilityRole="button"
              accessibilityLabel={`${u.name}${membership.role === "admin" ? ", admin" : ""}`}
              onPress={() => router.push({ pathname: "/member/[id]", params: { id: u.id } })}
              className="w-[80px] items-center gap-stack py-stack active:opacity-60"
            >
              <Avatar user={u} size={56} />
              <Text className="text-[13px] leading-[18px] text-foreground">{u.id === me.id ? "You" : firstName(u.name)}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <SectionTitle
          action={
            members.length > 1 ? (
              <Button variant="tinted" onPress={sayThanks}>
                Say thanks
              </Button>
            ) : undefined
          }
        >
          Thanks
        </SectionTitle>
      </View>
    </View>
  );

  const footer = (
    <View style={readable} className="pt-group">
      <NavRow icon="key" label={admin ? "Household admin" : "Household details"} onPress={() => router.push("/admin")} />
      <Line inset={20 + 24 + 12} />
      <NavRow icon="person.circle" label="Your households" onPress={() => router.push("/households")} />
      <View className="items-center gap-inline px-margin pt-pause">
        <Text style={{ fontFamily: display.heavy, fontSize: 17, letterSpacing: 3, color: c.mutedForeground }}>HOMEBASE</Text>
        <Text className="text-center text-[13px] leading-[18px] text-muted-foreground">Everything the house agreed, by the front door.</Text>
      </View>
    </View>
  );

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: bottom }}
      data={thanks}
      keyExtractor={(k) => k.id}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      ListEmptyComponent={
        <View style={readable} className="px-margin">
          <Text className="text-[15px] leading-[20px] text-muted-foreground">When someone goes out of their way, say so here. A thank-you gives them 5 points.</Text>
        </View>
      }
      ItemSeparatorComponent={() => <View style={readable}><Line inset={20 + 36 + 12} /></View>}
      renderItem={({ item: k }) => (
        <View style={readable} className="flex-row gap-item px-margin py-item">
          <Avatar user={user(k.fromId)} />
          <View className="flex-1 gap-inline">
            <Text className="text-[15px] font-semibold leading-[20px] text-foreground">
              {k.fromId === me.id ? "You" : firstName(user(k.fromId).name)} thanked {k.toId === me.id ? "you" : firstName(user(k.toId).name)}
            </Text>
            <Text className="text-[17px] leading-[22px] text-foreground">{k.message}</Text>
            <Text className="text-[13px] leading-[18px] text-muted-foreground">{ago(k.at, now)}</Text>
          </View>
        </View>
      )}
    />
  );
}
