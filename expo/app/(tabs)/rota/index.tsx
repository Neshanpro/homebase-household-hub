import { router } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { FadeIn } from "react-native-reanimated";

import { openAdd, openTask, useTaskActions } from "@/components/hb/actions";
import { Text } from "@/components/hb/Text";
import { Answer, Appreciate, Avatar, Card, Check, Fab, Icon, Line, Menu, NoHouse, ScreenHeader, UnderlineTabs, useChange, useTabBottom } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { tick } from "@/lib/haptics";
import { dayHeading, dayNumber, firstName, nearDay, repeatLabel, soft, weekdayName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import { act, syncThrough } from "@/lib/homebase/store";
import type { Task, Template } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { useReduceMotion } from "@/lib/motion";
import { display, useDepth, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

type Tab = "mine" | "household" | "recurring";
type Row = { key: string; task?: Task; template?: Template };

export default function Rota() {
  const { s, me, household, hid, today } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const depth = useDepth();
  const reduce = useReduceMotion();
  const { change, record } = useChange();
  const taskActions = useTaskActions();
  const [tab, setTab] = useState<Tab>("mine");
  const [day, setDay] = useState<string | null>(null);

  const selected = day ?? today;
  const monday = L.weekStart(selected);
  const sunday = L.shiftDay(monday, 6);
  // A week further ahead than is usually kept made gets its repeating tasks when it is looked at. Safe to repeat.
  useEffect(() => {
    if (sunday > L.shiftDay(today, L.HORIZON)) syncThrough(today, sunday);
  }, [sunday, today]);

  const shiftWeek = (by: number) => {
    tick();
    setDay(L.shiftDay(selected, by));
  };
  // A sideways swipe on the week changes it; up and down still scrolls the page.
  const swipe = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-24, 24],
    failOffsetY: [-16, 16],
    onDeactivate: (e) => {
      if (e.canceled) return;
      if (e.translationX <= -40) shiftWeek(7);
      else if (e.translationX >= 40) shiftWeek(-7);
    },
  });

  if (!household) return <NoHouse />;

  const week = Array.from({ length: 7 }, (_, i) => L.shiftDay(monday, i));
  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const first = (id: string) => (id === me.id ? "You" : firstName(user(id).name));
  const tasks = L.scoped(s.tasks, hid);
  const templates = L.scoped(s.templates, hid).filter((t) => t.status !== "ended");
  const template = (id?: string) => (id ? s.templates.find((t) => t.id === id) : undefined);
  const inTab = (t: Task) => (tab === "household" ? t.assigneeId !== me.id : t.assigneeId === me.id);

  const dayTasks = tasks.filter((t) => t.day === selected && inTab(t)).sort((a, b) => Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)) || a.title.localeCompare(b.title));
  const myTemplates = templates.filter((t) => t.assigneeId === me.id && t.status === "agreed");
  const rows: Row[] =
    tab === "recurring"
      ? [...templates].sort((a, b) => Number(a.status !== "proposed") - Number(b.status !== "proposed") || Number(b.assigneeId === me.id) - Number(a.assigneeId === me.id) || a.title.localeCompare(b.title)).map((t) => ({ key: t.id, template: t }))
      : dayTasks.map((t) => ({ key: t.id, task: t }));

  const strip = (
    <GestureDetector gesture={swipe}>
      <Animated.View key={monday} entering={reduce ? undefined : FadeIn.duration(200)} className="flex-row px-[12px] pb-inline pt-item" accessibilityRole="tablist" accessibilityLabel="Days of this week. Swipe sideways to change week.">
        {week.map((key) => {
          const on = key === selected;
          const has = tasks.some((t) => t.day === key && t.status !== "declined" && inTab(t));
          const left = tasks.some((t) => t.day === key && t.status === "agreed" && !t.doneAt && inTab(t));
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${weekdayName(key)} ${dayNumber(key)}${key === today ? ", today" : ""}${left ? ", something is still to do" : has ? ", something is scheduled" : ""}`}
              onPress={() => {
                tick();
                setDay(key);
              }}
              className="min-h-[76px] flex-1 items-center gap-[6px] active:opacity-70"
            >
              <View className={cn("w-full items-center gap-[2px] rounded-card py-stack", on && "bg-primary")} style={{ maxWidth: 46 }}>
                <Text className={cn("text-[13px] leading-[18px]", on ? "font-semibold text-primary-foreground" : key === today ? "font-semibold text-accent" : "text-label")}>{weekdayName(key).slice(0, 3)}</Text>
                <Text style={{ fontFamily: display.bold, fontSize: 17, lineHeight: 22, color: on ? c.primaryForeground : c.foreground, fontVariant: ["tabular-nums"] }}>{dayNumber(key)}</Text>
              </View>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: left ? c.accent : has ? c.success : "transparent" }} />
            </Pressable>
          );
        })}
      </Animated.View>
    </GestureDetector>
  );

  const header =
    tab === "recurring" ? (
      <View style={readable} className="px-margin pb-item pt-inset">
        <Text className="text-[15px] leading-[21px] text-muted-foreground">What comes round again. Anyone can propose one; it only starts when the person who would do it agrees.</Text>
      </View>
    ) : (
      <View style={readable}>
        {strip}
        <View className="flex-row items-center pb-stack pl-margin pr-[8px] pt-stack">
          <Text accessibilityRole="header" className="flex-1 font-display text-[22px] leading-[28px] text-foreground">
            {dayHeading(selected)}
          </Text>
          {selected !== today ? (
            <Button variant="ghost" accessibilityLabel="Go to today" onPress={() => setDay(null)}>
              Today
            </Button>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Earlier week" onPress={() => shiftWeek(-7)} className="h-[44px] w-[44px] items-center justify-center active:opacity-60">
            <Icon name="chevron.left" size={22} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Later week" onPress={() => shiftWeek(7)} className="h-[44px] w-[44px] items-center justify-center active:opacity-60">
            <Icon name="chevron.right" size={22} />
          </Pressable>
        </View>
      </View>
    );

  const empty = (
    <View style={readable} className="items-start gap-item px-margin pb-stack">
      <Text className="text-[15px] leading-[21px] text-muted-foreground">
        {tab === "mine"
          ? "Nothing is yours on this day. Add something for yourself, or suggest it to someone."
          : tab === "household"
            ? "Nothing is planned for the others on this day."
            : "Nothing repeats yet. Bins, the bathroom, the shared shop: set it once and it comes round by itself."}
      </Text>
      {tab === "household" ? null : (
        <Button variant="tinted" onPress={() => openAdd("duty", tab === "mine" ? { day: selected } : {})}>
          {tab === "mine" ? "Add a responsibility" : "Propose one"}
        </Button>
      )}
    </View>
  );

  const renderTask = (t: Task) => {
    const st = L.taskState(t, today);
    const isMine = t.assigneeId === me.id;
    const tpl = template(t.templateId);
    const done = st === "done";
    const asked = L.pendingHandover(s, t.id);
    // The last change that took effect, so a moved or handed-over task says where it came from.
    const last = L.taskTrail(s, t.id).filter((x) => x.decision === "accepted").pop();
    const came = last ? (last.kind === "move" ? `moved from ${soft(nearDay(last.fromDay, today))}` : `taken over from ${first(last.fromAssigneeId).replace("You", "you")}`) : undefined;
    let note = [first(t.assigneeId), tpl ? repeatLabel(tpl.repeat, tpl.startDay) : undefined, came, st === "notDone" ? "not done" : undefined].filter(Boolean).join(" · ");
    if (st === "suggested") note = isMine ? `${first(t.proposedBy)} suggests this for you` : `${first(t.proposedBy)} suggested it. Waiting for ${first(t.assigneeId)}.`;
    else if (st === "declined") note = `${first(t.assigneeId)} can't take this one`;
    else if (asked && !done) note = asked.toAssigneeId === me.id ? `${first(t.assigneeId)} asks you to take this over. It stays with ${first(t.assigneeId)} until you answer.` : `${isMine ? "You've" : `${first(t.assigneeId)} has`} asked ${first(asked.toAssigneeId).replace("You", "you")} to take it. Still ${isMine ? "yours" : `${first(t.assigneeId)}'s`} until then.`;

    return (
      <View style={[readable, depth]} className="mx-inset rounded-card bg-card">
        <View className={cn("min-h-[64px] flex-row items-center pr-[2px]", isMine && st !== "suggested" && st !== "declined" ? "pl-[6px]" : "pl-inset")}>
          {isMine && (st === "open" || st === "done" || st === "notDone") ? (
            <Check
              shape="round"
              done={done}
              label={t.title}
              onPress={() => {
                tick();
                act((x) => L.toggleTask(x, t.id, me.id, Date.now()));
              }}
            />
          ) : (
            <View className="mr-item" style={{ opacity: st === "suggested" || st === "declined" ? 0.5 : 1 }}>
              <Avatar user={user(t.assigneeId)} size={32} />
            </View>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={`${t.title}. Open its history`} onPress={() => openTask(t.id)} className="min-h-[64px] flex-1 justify-center py-stack pl-inline active:opacity-60">
            <Text className={cn("text-[17px] leading-[22px]", done || st === "declined" ? "text-muted-foreground" : "font-semibold text-foreground")}>{t.title}</Text>
            <Text className="text-[13px] leading-[18px] text-label">{note}</Text>
          </Pressable>
          {done && !isMine ? (
            <Appreciate
              on={Boolean(t.appreciatedBy?.includes(me.id))}
              label={`Appreciate ${first(t.assigneeId)} for ${t.title}`}
              onPress={() => {
                tick();
                act((x) => L.toggleAppreciation(x, t.id, me.id));
              }}
            />
          ) : (
            <Menu label={`More for ${t.title}`} actions={taskActions(t)} color={c.mutedForeground} />
          )}
        </View>
        {st === "suggested" && isMine ? (
          <View className="px-inset pb-inset">
            <Answer subject={t.title} yes="Accept" no="Not now" onYes={() => change("It's yours. Thank you.", (x) => L.answerTask(x, t.id, me.id, true))} onNo={() => change("Declined", (x) => L.answerTask(x, t.id, me.id, false))} />
          </View>
        ) : null}
        {asked?.toAssigneeId === me.id && !t.doneAt ? (
          <View className="px-inset pb-inset">
            <Answer
              subject={t.title}
              yes="Take it"
              no="Not now"
              onYes={() => record("It's yours now", (x) => L.answerHandover(x, t.id, me.id, true, Date.now()))}
              onNo={() => record(`It stays with ${first(t.assigneeId)}`, (x) => L.answerHandover(x, t.id, me.id, false, Date.now()))}
            />
          </View>
        ) : null}
        {st === "declined" || (st === "suggested" && !isMine && t.proposedBy === me.id) ? (
          <View className="flex-row gap-stack px-inset pb-inset">
            {st === "declined" ? (
              <Button variant="tinted" accessibilityLabel={`I'll do it: ${t.title}`} onPress={() => change("It's yours. Thank you.", (x) => L.claimTask(x, t.id, me.id))}>
                I'll do it
              </Button>
            ) : null}
            {t.proposedBy === me.id ? (
              <Button variant="quiet" accessibilityLabel={`${st === "declined" ? "Remove" : "Take back"}: ${t.title}`} onPress={() => change(st === "declined" ? "Removed" : "Suggestion taken back", (x) => L.withdrawTask(x, t.id, me.id))}>
                {st === "declined" ? "Remove" : "Take back"}
              </Button>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  /** One repeating responsibility: the repeat mark, its title and its rhythm. */
  const templateRow = (t: Template, withOwner: boolean) => {
    const isMine = t.assigneeId === me.id;
    const waiting = t.status === "proposed";
    const rhythm = repeatLabel(t.repeat, t.startDay);
    const sub = waiting
      ? isMine
        ? `${rhythm} · ${first(t.proposedBy)} proposes this for you`
        : `${rhythm} · proposed by ${first(t.proposedBy).replace("You", "you")}, waiting for ${first(t.assigneeId)}`
      : t.status === "declined"
        ? `${rhythm} · ${first(t.assigneeId)} declined`
        : withOwner
          ? `${rhythm} · ${first(t.assigneeId)}`
          : rhythm;
    return (
      <View>
        <View className="min-h-[64px] flex-row items-center gap-item pl-inset pr-[2px]">
          <View style={{ opacity: t.status === "agreed" ? 1 : 0.5 }}>
            <Icon name="repeat" size={22} color={c.primary} />
          </View>
          <View className="flex-1 py-stack">
            <Text className={cn("text-[17px] leading-[22px]", t.status === "declined" ? "text-muted-foreground" : "font-semibold text-foreground")}>{t.title}</Text>
            <Text className="text-[13px] leading-[18px] text-label">{sub}</Text>
          </View>
          {t.status === "agreed" && isMine ? (
            <Menu label={`More for ${t.title}`} color={c.mutedForeground} actions={[{ label: "Stop repeating", destructive: true, onPress: () => change("Stopped. What you've done stays in your history.", (x) => L.endTemplate(x, t.id, me.id, Date.now())) }]} />
          ) : (
            <View className="w-[16px]" />
          )}
        </View>
        {waiting && isMine ? (
          <View className="px-inset pb-inset">
            <Answer
              subject={t.title}
              yes="Agree"
              no="Not now"
              onYes={() => change("Agreed. It's in your week from now on.", (x) => L.answerTemplate(x, t.id, me.id, true, Date.now()))}
              onNo={() => change("Declined. Nothing was scheduled.", (x) => L.answerTemplate(x, t.id, me.id, false, Date.now()))}
            />
          </View>
        ) : null}
        {t.status !== "agreed" && t.proposedBy === me.id ? (
          <View className="flex-row px-inset pb-inset">
            <Button variant="quiet" accessibilityLabel={`Take back: ${t.title}`} onPress={() => change("Proposal taken back", (x) => L.endTemplate(x, t.id, me.id, Date.now()))}>
              Take back
            </Button>
          </View>
        ) : null}
      </View>
    );
  };

  const footer =
    tab === "mine" ? (
      <View style={readable} className="pt-group">
        <Text accessibilityRole="header" className="px-margin pb-stack font-display text-[22px] leading-[28px] text-foreground">
          Recurring
        </Text>
        {myTemplates.length === 0 ? (
          <View className="items-start gap-item px-margin">
            <Text className="text-[15px] leading-[21px] text-muted-foreground">Nothing of yours repeats yet.</Text>
            <Button variant="tinted" onPress={() => openAdd("duty")}>
              Add one that repeats
            </Button>
          </View>
        ) : (
          <Card>
            {myTemplates.map((t, i) => (
              <View key={t.id}>
                {i ? <Line inset={16 + 22 + 12} /> : null}
                {templateRow(t, false)}
              </View>
            ))}
          </Card>
        )}
      </View>
    ) : undefined;

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title="Responsibilities"
        actions={[
          { label: "Promises", onPress: () => router.push("/promises") },
          { label: "New responsibility", onPress: () => openAdd("duty", tab === "recurring" ? {} : { day: selected }) },
          { label: "Go to today", onPress: () => setDay(null) },
        ]}
      />
      <UnderlineTabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { label: "My tasks", value: "mine" },
          { label: "Household", value: "household" },
          { label: "Recurring", value: "recurring" },
        ]}
      />
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: bottom + 72 }}
        data={rows}
        keyExtractor={(r) => r.key}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        ItemSeparatorComponent={() => <View className="h-[8px]" />}
        renderItem={({ item }) =>
          item.task ? (
            renderTask(item.task)
          ) : (
            <View style={[readable, depth]} className="mx-inset rounded-card bg-card">
              {templateRow(item.template!, true)}
            </View>
          )
        }
      />
      <Fab label="New responsibility" onPress={() => openAdd("duty", tab === "recurring" ? {} : { day: selected })} />
    </View>
  );
}
