import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Answer, Appreciate, Avatar, Check, Eyebrow, Icon, Line, NoHouse, Plate, SectionTitle, Status, useTabBottom } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { success, tick } from "@/lib/haptics";
import { ago, firstName, longDate, nearDay, repeatLabel, soft } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import type { State, User } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { useEntrance } from "@/lib/motion";
import { display, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const count = (n: number) => COUNT[n] ?? String(n);

/** One thing waiting for your answer: who it is with, what it is, and how to answer. */
function Ask({ user, title, detail, children, onPress }: { user: User; title: string; detail: string; children?: ReactNode; onPress?: () => void }) {
  const body = (
    <>
      <Avatar user={user} />
      <View className="flex-1 gap-inline">
        <Text className="text-[13px] leading-[18px] text-label">{detail}</Text>
        <Text className="text-[17px] leading-[22px] text-foreground">{title}</Text>
        {children ? <View className="pt-stack">{children}</View> : null}
      </View>
      {onPress ? <Icon name="chevron.right" size={20} /> : null}
    </>
  );
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} className="min-h-[64px] flex-row items-center gap-item px-margin py-item active:bg-secondary">
        {body}
      </Pressable>
    );
  }
  return <View className="flex-row gap-item px-margin py-item">{body}</View>;
}

export default function Today() {
  const { s, me, household, hid, today, now } = useHouse();
  const insets = useSafeAreaInsets();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const toast = useToast();
  const enter = useEntrance("today");

  if (!household) return <NoHouse />;

  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const first = (id: string) => firstName(user(id).name);
  const tasks = L.scoped(s.tasks, hid).filter((t) => t.status === "agreed");
  const todays = tasks.filter((t) => t.day === today);
  const mine = todays.filter((t) => t.assigneeId === me.id);
  const others = todays.filter((t) => t.assigneeId !== me.id);
  const left = mine.filter((t) => !t.doneAt).length;
  // The house's day as one thing: how much of today is done, by everyone together. Nobody is counted separately.
  const doneToday = todays.filter((t) => t.doneAt).length;
  const people = [...new Set(todays.map((t) => t.assigneeId))];
  const coming = tasks
    .filter((t) => t.assigneeId === me.id && t.day > today && !t.doneAt)
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(0, 3);
  const template = (id?: string) => (id ? s.templates.find((t) => t.id === id) : undefined);
  const promises = L.scoped(s.commitments, hid)
    .filter((p) => p.userId === me.id && !p.keptAt && !p.missedAt)
    .sort((a, b) => a.due.localeCompare(b.due));
  const waiting = L.waitingOn(s, hid, me.id);
  const open = L.scoped(s.offers, hid)
    .filter((o) => !o.takenBy && o.fromId !== me.id)
    .slice(0, 3);
  // Offers you accepted and still have to carry out.
  const agreed = L.scoped(s.offers, hid).filter((o) => o.takenBy === me.id && L.offerState(o) === "accepted");
  const thanks = L.scoped(s.thanks, hid).sort((a, b) => b.at - a.at)[0];

  const headline = mine.length === 0 ? "Nothing is yours today." : left === 0 ? "Your day is done." : `${count(left)} ${left === 1 ? "thing" : "things"} left for you today.`;
  const sub = waiting.length > 0 ? `${count(waiting.length)} ${waiting.length === 1 ? "thing is" : "things are"} waiting for your answer.` : left === 0 && coming[0] ? `Next: ${coming[0].title.toLowerCase()}, ${soft(nearDay(coming[0].day, today))}.` : undefined;

  const change = (message: string, fn: (x: State) => State) => {
    tick();
    const { undo } = act(fn);
    toast.show({ message, action: { label: "Undo", onPress: undo } });
  };

  // An answer given to someone else goes on the record as it is: it is not offered an Undo that would erase it.
  const record = (message: string, fn: (x: State) => State, _firm?: boolean) => {
    tick();
    if (act(fn).changed) toast.show({ message });
  };
  const empty = todays.length === 0 && promises.length === 0 && open.length === 0 && waiting.length === 0 && coming.length === 0 && !thanks;

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: bottom }} showsVerticalScrollIndicator={false}>
        <View style={readable}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${household.number} ${household.name}. Change household`}
            onPress={() => router.push("/households")}
            className="min-h-[56px] flex-row items-center gap-item px-margin active:opacity-70"
          >
            <Plate number={household.number} size={40} />
            <View className="flex-1">
              <Text className="font-display-semi text-[17px] leading-[22px] text-foreground">{household.name}</Text>
              <Text className="text-[13px] leading-[18px] text-label">{longDate(today)}</Text>
            </View>
            <Icon name="chevron.down" size={22} />
          </Pressable>

          <Animated.View entering={enter(0)}>
            <View className="gap-stack px-margin pb-inset pt-group">
              <Eyebrow>Today, together</Eyebrow>
              <Text accessibilityRole="header" style={{ fontFamily: display.heavy, fontSize: 34, lineHeight: 40, letterSpacing: -0.6, color: c.primary }}>
                {headline}
              </Text>
              {sub ? (
                <View className="flex-row items-center gap-stack">
                  {waiting.length > 0 ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.coralInk }} /> : null}
                  <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{sub}</Text>
                </View>
              ) : null}
              {todays.length > 0 ? (
                <View className="gap-stack pt-item" accessible accessibilityLabel={`${doneToday} of ${todays.length} done across the house today`}>
                  <View className="flex-row gap-[3px]">
                    {todays.map((t, i) => (
                      <View key={t.id} className={cn("h-[4px] flex-1 rounded-full", i < doneToday ? "bg-primary" : "bg-foreground/[0.14]")} />
                    ))}
                  </View>
                  <View className="flex-row items-center gap-item">
                    <View className="flex-row">
                      {people.map((id, i) => (
                        <View key={id} style={{ marginLeft: i ? -8 : 0, borderRadius: 16, borderWidth: 2, borderColor: c.background }}>
                          <Avatar user={user(id)} size={24} />
                        </View>
                      ))}
                    </View>
                    <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">
                      {doneToday === todays.length ? "Everything for today is done across the house." : `${count(doneToday)} of ${count(todays.length).toLowerCase()} done across the house so far.`}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          </Animated.View>

          {mine.length > 0 ? (
            <Animated.View entering={enter(1)}>
              <SectionTitle className="mt-inset">Your part today</SectionTitle>
              {mine.map((t, i) => {
                const tpl = template(t.templateId);
                return (
                  <View key={t.id}>
                    {i ? <Line inset={20 + 44 + 4} /> : null}
                    <View className="min-h-[60px] flex-row items-center gap-inline pl-[10px] pr-margin">
                      <Check
                        done={Boolean(t.doneAt)}
                        label={t.title}
                        onPress={() => {
                          tick();
                          act((st) => L.toggleTask(st, t.id, me.id, Date.now()));
                          if (!t.doneAt && left === 1) success();
                        }}
                      />
                      <Pressable accessibilityRole="button" accessibilityLabel={`${t.title}. Open its history`} onPress={() => router.push({ pathname: "/task/[id]", params: { id: t.id } })} className="min-h-[60px] flex-1 flex-row items-center gap-item active:opacity-60">
                        <View className="flex-1">
                          <Text className={cn("text-[17px] leading-[22px]", t.doneAt ? "text-muted-foreground" : "text-foreground")} style={{ textDecorationLine: t.doneAt ? "line-through" : "none" }}>
                            {t.title}
                          </Text>
                          {tpl && !t.doneAt ? <Text className="text-[13px] leading-[18px] text-label">{repeatLabel(tpl.repeat, tpl.startDay)}</Text> : null}
                        </View>
                        <Icon name="chevron.right" size={18} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </Animated.View>
          ) : null}

          {waiting.length > 0 ? (
            <>
              <SectionTitle>Waiting on you</SectionTitle>
              {waiting.map((w, i) => (
                <View key={w.key}>
                  {i ? <Line inset={20 + 36 + 12} /> : null}
                  {w.kind === "task" ? (
                    <Ask user={user(w.task.proposedBy)} detail={`${first(w.task.proposedBy)} suggests this for you, ${soft(nearDay(w.task.day, today))}`} title={w.task.title}>
                      <Answer
                        subject={w.task.title}
                        yes="Accept"
                        no="Not now"
                        onYes={() => change("It's yours. Thank you.", (x) => L.answerTask(x, w.task.id, me.id, true))}
                        onNo={() => change(`${first(w.task.proposedBy)} will see you can't take it`, (x) => L.answerTask(x, w.task.id, me.id, false))}
                      />
                    </Ask>
                  ) : w.kind === "handover" ? (
                    <Ask user={user(w.task.assigneeId)} detail={`${first(w.task.assigneeId)} asks you to take this over, ${soft(nearDay(w.task.day, today))}`} title={w.task.title}>
                      <Answer
                        subject={w.task.title}
                        yes="Take it"
                        no="Not now"
                        onYes={() => record("It's yours now", (x) => L.answerHandover(x, w.task.id, me.id, true, Date.now()))}
                        onNo={() => record(`It stays with ${first(w.task.assigneeId)}`, (x) => L.answerHandover(x, w.task.id, me.id, false, Date.now()))}
                      />
                    </Ask>
                  ) : w.kind === "template" ? (
                    <Ask
                      user={user(w.template.proposedBy)}
                      detail={`${first(w.template.proposedBy)} proposes you take this on, ${soft(repeatLabel(w.template.repeat, w.template.startDay))}`}
                      title={w.template.title}
                    >
                      <Answer
                        subject={w.template.title}
                        yes="Agree"
                        no="Not now"
                        onYes={() => change("Agreed. It's in your week from now on.", (x) => L.answerTemplate(x, w.template.id, me.id, true, Date.now()))}
                        onNo={() => change("Declined. Nothing was scheduled.", (x) => L.answerTemplate(x, w.template.id, me.id, false, Date.now()))}
                      />
                    </Ask>
                  ) : w.kind === "newday" ? (
                    <Ask
                      user={user(w.commitment.userId)}
                      detail={`${first(w.commitment.userId)} asks to move a promise to ${soft(nearDay(w.commitment.renegotiation?.due ?? w.commitment.due, today))}`}
                      title={w.commitment.text}
                    >
                      <Answer
                        subject={w.commitment.text}
                        yes="That's fine"
                        no="I don't agree"
                        onYes={() => record("Moved", (x) => L.answerCommitmentChange(x, w.commitment.id, me.id, true, Date.now()))}
                        onNo={() => record("Marked as not agreed", (x) => L.answerCommitmentChange(x, w.commitment.id, me.id, false, Date.now()))}
                      />
                    </Ask>
                  ) : w.kind === "proposal" ? (
                    <Ask
                      user={user(w.proposal.fromId)}
                      detail={`${first(w.proposal.fromId)} proposes ${w.proposal.clauseId ? "a change to the agreement" : "an addition to the agreement"}`}
                      title={w.proposal.title}
                      onPress={() => router.push({ pathname: "/proposal/[id]", params: { id: w.proposal.id } })}
                    />
                  ) : w.kind === "sign" ? (
                    <Ask user={me} detail="The agreement is waiting for your approval" title={`Version ${w.agreement.version}`} onPress={() => router.push("/agreement")} />
                  ) : (
                    <Ask
                      user={user(w.offer.fromId === me.id ? (w.offer.takenBy ?? me.id) : w.offer.fromId)}
                      detail={
                        w.kind === "terms"
                          ? `${first(L.pendingNegotiation(w.offer)?.byId ?? w.offer.fromId)} asks to change what you agreed`
                          : w.kind === "reward"
                            ? `${first(w.offer.takenBy ?? me.id)} did the task. Your part: ${w.offer.reward}`
                            : w.kind === "receipt"
                              ? `${first(w.offer.fromId)} says you've had: ${w.offer.reward}`
                              : "You two don't agree on this yet"
                      }
                      title={w.offer.title}
                      onPress={() => router.push({ pathname: "/offer/[id]", params: { id: w.offer.id } })}
                    />
                  )}
                </View>
              ))}
            </>
          ) : null}

          {promises.length > 0 || agreed.length > 0 ? (
            <>
              <SectionTitle>Your promises</SectionTitle>
              {promises.map((p, i) => {
                const st = L.commitmentState(p, today);
                return (
                  <View key={p.id}>
                    {i ? <Line inset={20 + 44 + 4} /> : null}
                    <View className="min-h-[60px] flex-row items-center gap-inline pl-[10px] pr-margin">
                      <Check
                        done={false}
                        label={`Kept: ${p.text}`}
                        onPress={() => {
                          tick();
                          const { undo } = act((x) => L.setCommitmentKept(x, p.id, me.id, true, Date.now()));
                          toast.show({ message: "Promise kept", action: { label: "Undo", onPress: undo } });
                        }}
                      />
                      <Pressable accessibilityRole="button" accessibilityLabel={`${p.text}. Open its history`} onPress={() => router.push({ pathname: "/promise/[id]", params: { id: p.id } })} className="min-h-[60px] flex-1 justify-center active:opacity-60">
                        <Text className="text-[17px] leading-[22px] text-foreground">{p.text}</Text>
                      </Pressable>
                      {st === "overdue" ? <Status tone="warning">Overdue</Status> : st === "disputed" ? <Status tone="warning">Disputed</Status> : st === "renegotiation" ? <Status tone="accent">New day asked</Status> : <Text className="text-[15px] text-muted-foreground">{nearDay(p.due, today)}</Text>}
                    </View>
                  </View>
                );
              })}
              {agreed.map((o, i) => (
                <View key={o.id}>
                  {i || promises.length ? <Line inset={20 + 44 + 4} /> : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: "/offer/[id]", params: { id: o.id } })}
                    className="min-h-[60px] flex-row items-center gap-item py-stack pl-[14px] pr-margin active:bg-secondary"
                  >
                    <Avatar user={user(o.fromId)} />
                    <View className="flex-1">
                      <Text className="text-[17px] leading-[22px] text-foreground">{o.title}</Text>
                      <Text className="text-[13px] leading-[18px] text-label">
                        Agreed with {first(o.fromId)}
                        {o.deadline ? `, by ${soft(nearDay(o.deadline, today))}` : ""}
                      </Text>
                    </View>
                    <Icon name="chevron.right" size={20} />
                  </Pressable>
                </View>
              ))}
            </>
          ) : null}

          {coming.length > 0 ? (
            <>
              <SectionTitle>Coming up</SectionTitle>
              {coming.map((t, i) => (
                <View key={t.id}>
                  {i ? <Line /> : null}
                  <Pressable accessibilityRole="button" accessibilityLabel={`${t.title}, ${nearDay(t.day, today)}. Open its history`} onPress={() => router.push({ pathname: "/task/[id]", params: { id: t.id } })} className="min-h-[52px] flex-row items-center gap-item px-margin active:bg-secondary">
                    <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{t.title}</Text>
                    <Text className="text-[15px] text-muted-foreground">{nearDay(t.day, today)}</Text>
                  </Pressable>
                </View>
              ))}
            </>
          ) : null}

          {others.length > 0 ? (
            <>
              <SectionTitle>Around the house today</SectionTitle>
              {others.map((t, i) => (
                <View key={t.id}>
                  {i ? <Line inset={20 + 36 + 12} /> : null}
                  <View className="flex-row items-center pr-[8px]">
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push({ pathname: "/member/[id]", params: { id: t.assigneeId } })}
                      className="min-h-[56px] flex-1 flex-row items-center gap-item pl-margin active:bg-secondary"
                    >
                      <Avatar user={user(t.assigneeId)} />
                      <Text className={cn("flex-1 text-[17px] leading-[22px]", t.doneAt ? "text-muted-foreground" : "text-foreground")}>{t.title}</Text>
                    </Pressable>
                    {t.doneAt ? (
                      <Appreciate
                        on={Boolean(t.appreciatedBy?.includes(me.id))}
                        label={`Appreciate ${first(t.assigneeId)} for ${t.title}`}
                        onPress={() => {
                          tick();
                          act((st) => L.toggleAppreciation(st, t.id, me.id));
                        }}
                      />
                    ) : (
                      <Text className="pl-stack pr-[12px] text-[15px] text-muted-foreground">To do</Text>
                    )}
                  </View>
                </View>
              ))}
            </>
          ) : null}

          {open.length > 0 ? (
            <>
              <SectionTitle
                action={
                  <Button variant="ghost" accessibilityLabel="See all offers" onPress={() => router.push("/offers")}>
                    See all
                  </Button>
                }
              >
                Someone needs a hand
              </SectionTitle>
              {open.map((o, i) => (
                <View key={o.id}>
                  {i ? <Line inset={20 + 36 + 12} /> : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: "/offer/[id]", params: { id: o.id } })}
                    className="min-h-[64px] flex-row items-center gap-item px-margin py-item active:bg-secondary"
                  >
                    <Avatar user={user(o.fromId)} />
                    <View className="flex-1 gap-inline">
                      <Text className="text-[17px] leading-[22px] text-foreground">{o.title}</Text>
                      <Text className="text-[15px] leading-[20px] text-muted-foreground">{o.reward ? `In return: ${o.reward}` : "A favour, nothing in return"}</Text>
                    </View>
                    <Icon name="chevron.right" size={20} />
                  </Pressable>
                </View>
              ))}
            </>
          ) : null}

          {thanks ? (
            <>
              <SectionTitle
                action={
                  <Button variant="tinted" onPress={() => router.push({ pathname: "/add", params: { kind: "thanks" } })}>
                    Say thanks
                  </Button>
                }
              >
                Noticed lately
              </SectionTitle>
              <View className="flex-row gap-item px-margin py-stack">
                <Icon name="heart.fill" size={20} color={c.coralInk} />
                <View className="flex-1 gap-inline">
                  <Text className="text-[17px] leading-[24px] text-foreground">{thanks.message}</Text>
                  <Text className="text-[13px] leading-[18px] text-label">
                    {thanks.fromId === me.id ? "You" : first(thanks.fromId)} to {thanks.toId === me.id ? "you" : first(thanks.toId)}, {soft(ago(thanks.at, now))}
                  </Text>
                </View>
              </View>
            </>
          ) : null}

          {empty ? (
            <View className="items-center gap-item px-margin pt-pause">
              <Text className="text-center text-[15px] leading-[21px] text-muted-foreground">Responsibilities, promises and offers for this household will show here.</Text>
              <Button onPress={() => router.push({ pathname: "/add", params: { kind: "duty" } })}>Add a responsibility</Button>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
