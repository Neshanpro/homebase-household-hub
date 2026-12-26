import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { openAdd, openTask, useTaskActions } from "@/components/hb/actions";
import { Text } from "@/components/hb/Text";
import { Card, Check, Icon, Line, Menu, NavRow, NoHouse, useTabBottom } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { success, tick } from "@/lib/haptics";
import { firstName, greeting } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import { plantPicture } from "@/lib/homebase/pictures";
import { act } from "@/lib/homebase/store";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

export default function Today() {
  const { s, me, household, hid, today, now, members } = useHouse();
  const insets = useSafeAreaInsets();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const taskActions = useTaskActions();

  if (!household) return <NoHouse />;

  const mine = L.scoped(s.tasks, hid).filter((t) => t.status === "agreed" && t.day === today && t.assigneeId === me.id);
  const left = mine.filter((t) => !t.doneAt).length;
  const waiting = L.waitingOn(s, hid, me.id);
  // The latest thank-you in the house, one addressed to me first.
  const thanks = L.scoped(s.thanks, hid).sort((a, b) => Number(b.toId === me.id) - Number(a.toId === me.id) || b.at - a.at)[0];
  const from = thanks ? s.users.find((u) => u.id === thanks.fromId) : undefined;

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 4, paddingBottom: bottom }} showsVerticalScrollIndicator={false}>
        <View style={readable}>
          <View className="h-[48px] flex-row items-center justify-between pl-margin pr-[8px]">
            <View className="flex-row items-center gap-stack" accessible accessibilityLabel="Homebase">
              <Icon name="house.fill" size={22} color={c.primary} />
              <Text className="font-display-heavy text-[17px] leading-[22px] text-primary" style={{ letterSpacing: 1.2 }}>
                HOMEBASE
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={waiting.length ? `Needs your reply, ${waiting.length}` : "Needs your reply"}
              onPress={() => router.push("/replies")}
              className="h-[44px] w-[44px] items-center justify-center active:opacity-60"
            >
              <Icon name="bell" size={24} color={c.foreground} />
              {waiting.length ? <View className="absolute right-[10px] top-[9px] h-[9px] w-[9px] rounded-full bg-coral" style={{ borderWidth: 1.5, borderColor: c.background }} /> : null}
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${household.name}, ${members.length} ${members.length === 1 ? "member" : "members"}. Switch household`}
            onPress={() => router.push("/households")}
            className="min-h-[44px] flex-row items-center gap-inline self-start px-margin active:opacity-60"
          >
            <Text className="text-[15px] font-semibold leading-[20px] text-foreground">{household.name}</Text>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">
              · {members.length} {members.length === 1 ? "member" : "members"}
            </Text>
            <Icon name="chevron.down" size={18} />
          </Pressable>

          <View>
            {/* The plant leans in from the right edge, behind nothing that can be pressed. */}
            <Image source={plantPicture} contentFit="contain" accessible={false} style={{ position: "absolute", right: -34, top: -18, width: 150, height: 210 }} />
            <View className="gap-stack pb-group pl-margin pr-[128px] pt-item">
              <Text accessibilityRole="header" className="font-display-heavy text-[32px] leading-[38px] text-foreground">
                {greeting(now)},{"\n"}
                {firstName(me.name)}
              </Text>
              <Text className="text-[15px] leading-[21px] text-muted-foreground">A few things to keep the home running smoothly today.</Text>
            </View>
          </View>

          <View className="mb-stack flex-row items-end justify-between px-margin">
            <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-foreground">
              Today
            </Text>
            <Text className="text-[15px] leading-[22px] text-muted-foreground" accessibilityLabel={`${mine.length} for you today, ${left} left`}>
              {mine.length}
            </Text>
          </View>
          <Card>
            {mine.length === 0 ? (
              <View className="items-start gap-item p-inset">
                <Text className="text-[15px] leading-[21px] text-muted-foreground">Nothing is yours today.</Text>
                <Button variant="tinted" onPress={() => openAdd("duty", { day: today })}>
                  Add a responsibility
                </Button>
              </View>
            ) : null}
            {mine.map((t, i) => (
              <View key={t.id}>
                {i ? <Line inset={16 + 44} /> : null}
                <View className="min-h-[64px] flex-row items-center pl-[6px] pr-[2px]">
                  <Check
                    done={Boolean(t.doneAt)}
                    label={t.title}
                    onPress={() => {
                      tick();
                      act((st) => L.toggleTask(st, t.id, me.id, Date.now()));
                      if (!t.doneAt && left === 1) success();
                    }}
                  />
                  <Pressable accessibilityRole="button" accessibilityLabel={`${t.title}. Open its history`} onPress={() => openTask(t.id)} className="min-h-[64px] flex-1 justify-center pl-inline active:opacity-60">
                    <Text className={cn("text-[17px] leading-[22px]", t.doneAt ? "text-muted-foreground" : "font-semibold text-foreground")}>{t.title}</Text>
                    <Text className="text-[13px] leading-[18px] text-label">{t.doneAt ? "Today" : "Your turn · Today"}</Text>
                  </Pressable>
                  <Menu label={`More for ${t.title}`} actions={taskActions(t)} color={c.mutedForeground} />
                </View>
              </View>
            ))}
          </Card>

          <Card className="mt-item">
            <NavRow icon="bubble.left" label="Needs your reply" detail={waiting.length ? String(waiting.length) : undefined} sub={waiting.length ? undefined : "Nothing is waiting for you"} onPress={() => router.push("/replies")} />
          </Card>

          {thanks && from ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Appreciation. ${thanks.fromId === me.id ? "You" : firstName(from.name)}: ${thanks.message}`}
              onPress={() => router.push("/appreciation")}
              className="mx-inset mt-item flex-row gap-item rounded-card bg-peach p-inset active:opacity-80"
            >
              <Icon name="heart.fill" size={22} color={c.coralInk} />
              <View className="flex-1 gap-inline">
                <Text className="text-[13px] font-bold leading-[18px] text-peach-foreground">Appreciation</Text>
                <Text className="text-[17px] leading-[23px] text-peach-foreground">
                  <Text className="text-[17px] font-bold leading-[23px] text-peach-foreground">{thanks.fromId === me.id ? "You" : firstName(from.name)}: </Text>
                  {thanks.message}
                </Text>
              </View>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
