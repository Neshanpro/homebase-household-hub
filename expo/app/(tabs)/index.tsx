import { router, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar, Check, Icon, Line, NoHouse, Plate, Points, SectionTitle, useTabBottom } from "@/components/hb/ui";
import { Meter } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Shelf } from "@/components/ui/Shelf";
import { useToast } from "@/components/ui/Toast";
import { success, tick } from "@/lib/haptics";
import { ago, firstName, longDate, nearDay } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { commitmentState, scoped, setCommitmentKept, shiftDay, takeOffer, toggleTask, weekStanding, weekStart } from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import { readable } from "@/lib/layout";
import { useEntrance } from "@/lib/motion";
import { display, useDepth, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

export default function Today() {
  const { s, me, household, hid, today, now } = useHouse();
  const insets = useSafeAreaInsets();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const toast = useToast();
  const focused = useIsFocused();
  const enter = useEntrance("today");
  const depth = useDepth();

  if (!household) return <NoHouse />;

  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const tasks = scoped(s.tasks, hid);
  const todays = tasks.filter((t) => t.day === today);
  const mine = todays.filter((t) => t.assigneeId === me.id);
  const others = todays.filter((t) => t.assigneeId !== me.id);
  const left = mine.filter((t) => !t.doneAt).length;
  const week = weekStanding(tasks, today);
  const tomorrow = tasks.find((t) => t.day === shiftDay(today, 1) && t.assigneeId === me.id);
  const promises = scoped(s.commitments, hid)
    .filter((p) => p.userId === me.id && !p.keptAt)
    .sort((a, b) => a.due.localeCompare(b.due));
  const open = scoped(s.offers, hid).filter((o) => !o.takenBy && o.fromId !== me.id);
  const thanks = scoped(s.thanks, hid)
    .sort((a, b) => b.at - a.at)
    .slice(0, 3);

  // Whoever else did the most this week: the person worth thanking once your own day is done.
  const from = weekStart(today);
  const tally = new Map<string, number>();
  for (const t of tasks) if (t.doneAt && t.day >= from && t.assigneeId !== me.id) tally.set(t.assigneeId, (tally.get(t.assigneeId) ?? 0) + 1);
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
  const topUser = top ? s.users.find((u) => u.id === top[0]) : undefined;

  const headline = mine.length === 0 ? "Nothing on you today" : left === 0 ? "All square today" : `${left} left for you today`;

  const toggle = (id: string, wasDone: boolean) => {
    tick();
    act((st) => toggleTask(st, id, me.id, Date.now()));
    if (!wasDone && left === 1) success();
  };

  return (
    <View className="flex-1 bg-background">
      {focused ? <StatusBar style="light" /> : null}
      <ScrollView contentContainerStyle={{ paddingBottom: bottom }} showsVerticalScrollIndicator={false}>
        {/* The door: the one surface that carries the colour. */}
        <View className="bg-door" style={{ paddingTop: insets.top + 12 }}>
          <View style={readable} className="px-margin pb-margin">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${household.number} ${household.name}. Change household`}
              onPress={() => router.push("/households")}
              className="min-h-[56px] flex-row items-center gap-item active:opacity-70"
            >
              <Plate number={household.number} size={48} />
              <View className="flex-1">
                <Text className="font-display-semi text-[17px] leading-[22px] text-door-foreground">{household.name}</Text>
                <Text className="text-[13px] leading-[18px] text-door-muted">{longDate(today)}</Text>
              </View>
              <Icon name="chevron.down" size={22} color={c.doorMuted} />
            </Pressable>

            <Animated.View entering={enter(0)}>
              <View className="pb-group pt-group">
                <Text accessibilityRole="header" accessibilityLabel={headline} style={{ fontFamily: display.heavy, fontSize: 40, lineHeight: 46, letterSpacing: -0.8, color: c.doorForeground }}>
                  {mine.length > 0 && left > 0 ? (
                    <>
                      <Text style={{ color: c.tile }}>{left}</Text> left for{"\n"}you today
                    </>
                  ) : (
                    headline
                  )}
                </Text>
                {left === 0 ? (
                  <Text className="mt-stack text-[15px] leading-[20px] text-door-muted">
                    {tomorrow ? `Tomorrow: ${tomorrow.title.toLowerCase()}` : "Nothing on you tomorrow either"}
                  </Text>
                ) : null}
              </View>
            </Animated.View>

            <Animated.View entering={enter(1)}>
              <View className="gap-stack">
                <View className="flex-row items-baseline">
                  <Text className="flex-1 text-[13px] leading-[18px] text-door-muted">The house this week</Text>
                  <Text className="text-[13px] leading-[18px] text-door-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                    {week.done} of {week.due} done
                  </Text>
                </View>
                <Meter bare kind="capacity" label="The house this week" value={week.done} max={Math.max(1, week.due)} valueText={`${week.done} of ${week.due} done`} color={c.tile} />
              </View>
            </Animated.View>
          </View>
        </View>

        <View style={readable}>
          {mine.length > 0 ? (
            <Animated.View entering={enter(2)} style={{ paddingTop: 16 }}>
              {mine.map((t, i) => (
                <View key={t.id}>
                  {i ? <Line inset={20 + 44 + 8} /> : null}
                  <View className="min-h-[60px] flex-row items-center gap-stack pl-[10px] pr-margin">
                    <Check done={Boolean(t.doneAt)} label={t.title} onPress={() => toggle(t.id, Boolean(t.doneAt))} />
                    <Text
                      className={cn("flex-1 text-[17px] leading-[22px]", t.doneAt ? "text-muted-foreground" : "text-foreground")}
                      style={{ textDecorationLine: t.doneAt ? "line-through" : "none" }}
                    >
                      {t.title}
                    </Text>
                    <Points value={t.points} />
                  </View>
                </View>
              ))}
            </Animated.View>
          ) : null}

          {mine.length > 0 && left === 0 && topUser ? (
            <View className="mx-margin mt-inset flex-row items-center gap-item rounded-card bg-card p-inset" style={depth}>
              <Avatar user={topUser} size={40} />
              <Text className="flex-1 text-[15px] leading-[20px] text-foreground">{firstName(topUser.name)} has done the most this week.</Text>
              <Button variant="tinted" onPress={() => router.push({ pathname: "/add", params: { kind: "thanks", to: topUser.id } })}>
                Say thanks
              </Button>
            </View>
          ) : null}

          {promises.length > 0 ? (
            <>
              <SectionTitle>Your promises</SectionTitle>
              {promises.map((p, i) => {
                const overdue = commitmentState(p, today) === "overdue";
                return (
                  <View key={p.id}>
                    {i ? <Line inset={20 + 44 + 8} /> : null}
                    <View className="min-h-[60px] flex-row items-center gap-stack pl-[10px] pr-margin">
                      <Check
                        done={false}
                        label={`Kept: ${p.text}`}
                        onPress={() => {
                          tick();
                          const { undo } = act((st) => setCommitmentKept(st, p.id, me.id, true, Date.now()));
                          toast.show({ message: "Promise kept", action: { label: "Undo", onPress: undo } });
                        }}
                      />
                      <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{p.text}</Text>
                      <Text className={cn("text-[15px]", overdue ? "font-semibold text-clay" : "text-muted-foreground")}>
                        {overdue ? "Overdue" : nearDay(p.due, today)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </>
          ) : null}

          {open.length > 0 ? (
            <>
              <SectionTitle>Up for grabs</SectionTitle>
              <Shelf
                data={open}
                keyExtractor={(o) => o.id}
                itemWidth={280}
                accessibilityLabel="Open offers"
                renderItem={(o) => (
                  <View className="mb-inset min-h-[168px] justify-between rounded-card bg-card p-inset" style={depth}>
                    <View className="gap-stack">
                      <View className="flex-row items-center gap-stack">
                        <Avatar user={user(o.fromId)} size={28} />
                        <Text className="flex-1 text-[13px] leading-[18px] text-muted-foreground">{firstName(user(o.fromId).name)} asks</Text>
                      </View>
                      <Text className="text-[17px] leading-[22px] text-foreground">{o.title}</Text>
                    </View>
                    <View className="mt-item flex-row items-center">
                      <View className="flex-1">
                        <Points value={o.points} size={22} />
                      </View>
                      <Button
                        variant="tinted"
                        onPress={() => {
                          tick();
                          const { undo } = act((st) => takeOffer(st, o.id, me.id));
                          toast.show({ message: "It's yours. Tick it off in Offers.", action: { label: "Undo", onPress: undo } });
                        }}
                      >
                        I'll take it
                      </Button>
                    </View>
                  </View>
                )}
              />
            </>
          ) : null}

          {others.length > 0 ? (
            <>
              <SectionTitle>Around the house</SectionTitle>
              {others.map((t, i) => (
                <View key={t.id}>
                  {i ? <Line inset={20 + 36 + 12} /> : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: "/member/[id]", params: { id: t.assigneeId } })}
                    className="min-h-[56px] flex-row items-center gap-item px-margin active:bg-secondary"
                  >
                    <Avatar user={user(t.assigneeId)} />
                    <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{t.title}</Text>
                    {t.doneAt ? <Icon name="checkmark.circle.fill" size={22} color={c.primary} /> : <Text className="text-[15px] text-muted-foreground">To do</Text>}
                  </Pressable>
                </View>
              ))}
            </>
          ) : null}

          {thanks.length > 0 ? (
            <>
              <SectionTitle>Thanks lately</SectionTitle>
              {thanks.map((k, i) => (
                <View key={k.id}>
                  {i ? <Line inset={20 + 36 + 12} /> : null}
                  <View className="flex-row gap-item px-margin py-item">
                    <Avatar user={user(k.fromId)} />
                    <View className="flex-1 gap-inline">
                      <Text className="text-[15px] font-semibold leading-[20px] text-foreground">
                        {k.fromId === me.id ? "You" : firstName(user(k.fromId).name)} thanked {k.toId === me.id ? "you" : firstName(user(k.toId).name)}
                      </Text>
                      <Text className="text-[15px] leading-[20px] text-foreground">{k.message}</Text>
                      <Text className="text-[13px] leading-[18px] text-muted-foreground">{ago(k.at, now)}</Text>
                    </View>
                  </View>
                </View>
              ))}
            </>
          ) : null}

          {todays.length === 0 && promises.length === 0 && open.length === 0 && thanks.length === 0 ? (
            <View className="items-center gap-item px-margin pt-pause">
              <Text className="text-center text-[15px] leading-[20px] text-muted-foreground">
                Responsibilities, promises and offers for this household will show here.
              </Text>
              <Button onPress={() => router.push("/rota")}>Open the rota</Button>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
