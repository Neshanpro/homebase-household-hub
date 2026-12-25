import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";

import { Appreciate, Avatar, Check, Line, NoHouse, SectionTitle, useTabBottom } from "@/components/hb/ui";
import { HeaderActions, SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { tick } from "@/lib/haptics";
import { dayNumber, firstName, nearDay, weekdayLetter, weekdayName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { commitmentState, dayKey, scoped, setCommitmentKept, shiftDay, taskState, toggleAppreciation, toggleTask, weekStart } from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import type { Commitment, Task } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { display, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

type View_ = "duties" | "promises";
type Row = { key: string; task?: Task; promise?: Commitment };

export default function Rota() {
  const { s, me, household, hid, today, admin } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const toast = useToast();
  const [view, setView] = useState<View_>("duties");
  const [day, setDay] = useState<string | null>(null);

  if (!household) return <NoHouse />;

  const selected = day ?? today;
  const monday = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const tasks = scoped(s.tasks, hid);
  const promises = scoped(s.commitments, hid).sort((a, b) => {
    if (Boolean(a.keptAt) !== Boolean(b.keptAt)) return a.keptAt ? 1 : -1;
    return a.keptAt ? (b.keptAt ?? 0) - (a.keptAt ?? 0) : a.due.localeCompare(b.due);
  });

  const rows: Row[] =
    view === "duties"
      ? tasks.filter((t) => t.day === selected).map((t) => ({ key: t.id, task: t }))
      : promises.map((p) => ({ key: p.id, promise: p }));

  const add =
    view === "promises"
      ? { icon: "plus" as const, label: "New promise", onPress: () => router.push({ pathname: "/add", params: { kind: "promise" } }) }
      : admin
        ? { icon: "plus" as const, label: "New responsibility", onPress: () => router.push({ pathname: "/add", params: { kind: "duty", day: selected } }) }
        : null;

  const header = (
    <View style={readable}>
      <View className="px-margin pt-stack">
        <SegmentedControl
          options={[
            { label: "Responsibilities", value: "duties" },
            { label: "Promises", value: "promises" },
          ]}
          value={view}
          onChange={setView}
        />
      </View>
      {view === "duties" ? (
        <>
          <View className="mt-inset flex-row px-[12px]" accessibilityRole="tablist">
            {week.map((key) => {
              const on = key === selected;
              const isToday = key === today;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${weekdayName(key)} ${dayNumber(key)}`}
                  onPress={() => {
                    tick();
                    setDay(key);
                  }}
                  className="min-h-[64px] flex-1 items-center justify-center gap-inline active:opacity-70"
                >
                  <Text className={cn("text-[13px] leading-[18px]", isToday ? "font-semibold text-clay" : "text-muted-foreground")}>{weekdayLetter(key)}</Text>
                  <View className={cn("h-[36px] w-[36px] items-center justify-center rounded-full", on && "bg-primary")}>
                    <Text style={{ fontFamily: display.bold, fontSize: 17, color: on ? c.primaryForeground : c.foreground, fontVariant: ["tabular-nums"] }}>
                      {dayNumber(key)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <SectionTitle className="mt-inset">{selected === today ? "Today" : weekdayName(selected)}</SectionTitle>
        </>
      ) : (
        <View className="h-[16px]" />
      )}
    </View>
  );

  // The household's recent contributions, with a way to say they were noticed.
  const lately = tasks
    .filter((t) => t.doneAt)
    .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))
    .slice(0, 6);
  const footer =
    view === "duties" && lately.length > 0 ? (
      <View style={readable}>
        <SectionTitle>Done lately</SectionTitle>
        {lately.map((t, i) => {
          const u = user(t.assigneeId);
          const isMine = u.id === me.id;
          const hearts = t.appreciatedBy ?? [];
          const by = hearts.map((id) => (id === me.id ? "you" : firstName(user(id).name))).join(" and ");
          return (
            <View key={t.id}>
              {i ? <Line inset={20 + 36 + 12} /> : null}
              <View className="min-h-[64px] flex-row items-center gap-item pl-margin pr-[8px]">
                <Avatar user={u} />
                <View className="flex-1">
                  <Text className="text-[17px] leading-[22px] text-foreground">{t.title}</Text>
                  <Text className="text-[13px] leading-[18px] text-muted-foreground">
                    {isMine ? "You" : firstName(u.name)} · {nearDay(dayKey(t.doneAt ?? 0), today)}
                    {by ? ` · appreciated by ${by}` : ""}
                  </Text>
                </View>
                {isMine ? (
                  <View className="w-[12px]" />
                ) : (
                  <Appreciate
                    on={hearts.includes(me.id)}
                    label={`Appreciate ${firstName(u.name)} for ${t.title}`}
                    onPress={() => {
                      tick();
                      act((x) => toggleAppreciation(x, t.id, me.id));
                    }}
                  />
                )}
              </View>
            </View>
          );
        })}
      </View>
    ) : undefined;

  const empty = (
    <View style={readable} className="items-center gap-item px-margin py-group">
      <Text className="text-center text-[15px] leading-[20px] text-muted-foreground">
        {view === "duties"
          ? `Nothing on the rota for ${selected === today ? "today" : weekdayName(selected)}.`
          : "Promises you make to the house, and whether they were kept, will show here."}
      </Text>
      {add ? <Button onPress={add.onPress}>{view === "duties" ? "Add a responsibility" : "Make a promise"}</Button> : null}
    </View>
  );

  return (
    <>
      <HeaderActions actions={add ? [add] : []} />
      <FlatList
        style={{ flex: 1, backgroundColor: c.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: bottom }}
        data={rows}
        keyExtractor={(r) => r.key}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={() => <View style={readable}><Line inset={20 + 44 + 4} /></View>}
        renderItem={({ item }) => {
          if (item.task) {
            const t = item.task;
            const st = taskState(t, today);
            const isMine = t.assigneeId === me.id;
            return (
              <View style={readable} className={cn("min-h-[60px] flex-row items-center gap-stack pr-margin", isMine ? "pl-[10px]" : "pl-margin")}>
                {isMine ? (
                  <Check
                    done={st === "done"}
                    label={t.title}
                    onPress={() => {
                      tick();
                      act((x) => toggleTask(x, t.id, me.id, Date.now()));
                    }}
                  />
                ) : (
                  <View className="mr-inline">
                    <Avatar user={user(t.assigneeId)} />
                  </View>
                )}
                <Text className={cn("flex-1 text-[17px] leading-[22px]", st === "done" ? "text-muted-foreground" : "text-foreground")}>{t.title}</Text>
                {st === "done" && !isMine ? (
                  <View style={{ marginRight: -12 }}>
                    <Appreciate
                      on={Boolean(t.appreciatedBy?.includes(me.id))}
                      label={`Appreciate ${firstName(user(t.assigneeId).name)} for ${t.title}`}
                      onPress={() => {
                        tick();
                        act((x) => toggleAppreciation(x, t.id, me.id));
                      }}
                    />
                  </View>
                ) : st === "missed" ? (
                  <Text className="text-[15px] text-muted-foreground">Not done</Text>
                ) : st === "open" && !isMine ? (
                  <Text className="text-[15px] text-muted-foreground">To do</Text>
                ) : null}
              </View>
            );
          }
          const p = item.promise!;
          const st = commitmentState(p, today);
          const isMine = p.userId === me.id;
          return (
            <View style={readable} className={cn("min-h-[60px] flex-row items-center gap-stack py-stack pr-margin", isMine ? "pl-[10px]" : "pl-margin")}>
              {isMine ? (
                <Check
                  done={st === "kept"}
                  label={`Kept: ${p.text}`}
                  onPress={() => {
                    tick();
                    const { undo } = act((x) => setCommitmentKept(x, p.id, me.id, st !== "kept", Date.now()));
                    if (st !== "kept") toast.show({ message: "Promise kept", action: { label: "Undo", onPress: undo } });
                  }}
                />
              ) : (
                <View className="mr-inline">
                  <Avatar user={user(p.userId)} />
                </View>
              )}
              <Text className={cn("flex-1 text-[17px] leading-[22px]", st === "kept" ? "text-muted-foreground" : "text-foreground")}>{p.text}</Text>
              <Text className={cn("text-[15px]", st === "overdue" ? "font-semibold text-clay" : "text-muted-foreground")}>
                {st === "kept" ? "Kept" : st === "overdue" ? "Overdue" : nearDay(p.due, today)}
              </Text>
            </View>
          );
        }}
      />
    </>
  );
}
