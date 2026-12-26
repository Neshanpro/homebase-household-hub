import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";

import { Answer, Appreciate, Avatar, Check, Icon, Lede, Line, NoHouse, Status, useTabBottom } from "@/components/hb/ui";
import { HeaderActions, MenuButton, SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { tick } from "@/lib/haptics";
import { dayNumber, firstName, longDate, nearDay, repeatLabel, soft, weekdayLetter, weekdayName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import { PROMISE_STATE } from "@/lib/homebase/offerText";
import { act } from "@/lib/homebase/store";
import type { Commitment, State, Task, Template } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { display, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

type View_ = "week" | "repeating" | "promises";
type Row = { key: string; task?: Task; template?: Template; promise?: Commitment };

const PROMISE = PROMISE_STATE;

export default function Rota() {
  const { s, me, household, hid, today } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const toast = useToast();
  const [view, setView] = useState<View_>("week");
  const [day, setDay] = useState<string | null>(null);

  if (!household) return <NoHouse />;

  const selected = day ?? today;
  const monday = L.weekStart(selected);
  const week = Array.from({ length: 7 }, (_, i) => L.shiftDay(monday, i));
  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const first = (id: string) => (id === me.id ? "You" : firstName(user(id).name));
  const tasks = L.scoped(s.tasks, hid);
  const templates = L.scoped(s.templates, hid).filter((t) => t.status !== "ended");
  const template = (id?: string) => (id ? s.templates.find((t) => t.id === id) : undefined);
  const rank: Record<L.CommitmentState, number> = { renegotiation: 0, disputed: 0, overdue: 1, open: 1, renegotiated: 1, kept: 2, missed: 2 };
  const promises = L.scoped(s.commitments, hid).sort((a, b) => {
    const [ra, rb] = [rank[L.commitmentState(a, today)], rank[L.commitmentState(b, today)]];
    if (ra !== rb) return ra - rb;
    return ra === 2 ? (b.keptAt ?? b.missedAt ?? 0) - (a.keptAt ?? a.missedAt ?? 0) : a.due.localeCompare(b.due);
  });

  const change = (message: string, fn: (x: State) => State) => {
    tick();
    const { undo, changed } = act(fn);
    if (changed) toast.show({ message, action: { label: "Undo", onPress: undo } });
  };
  // An answer given to someone else goes on the record as it is: it is not offered an Undo that would erase it.
  const record = (message: string, fn: (x: State) => State, _firm?: boolean) => {
    tick();
    if (act(fn).changed) toast.show({ message });
  };
  const add = (kind: string, params: Record<string, string> = {}) => router.push({ pathname: "/add", params: { kind, ...params } });

  const dayTasks = tasks
    .filter((t) => t.day === selected)
    .sort((a, b) => Number(b.assigneeId === me.id) - Number(a.assigneeId === me.id) || Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)));
  const rows: Row[] =
    view === "week"
      ? dayTasks.map((t) => ({ key: t.id, task: t }))
      : view === "repeating"
        ? [...templates].sort((a, b) => Number(a.status !== "proposed") - Number(b.status !== "proposed") || a.title.localeCompare(b.title)).map((t) => ({ key: t.id, template: t }))
        : promises.map((p) => ({ key: p.id, promise: p }));

  const action =
    view === "promises"
      ? { icon: "plus" as const, label: "New promise", onPress: () => add("promise") }
      : { icon: "plus" as const, label: "New responsibility", onPress: () => add("duty", view === "week" ? { day: selected } : {}) };

  const mineLeft = dayTasks.filter((t) => t.assigneeId === me.id && t.status === "agreed" && !t.doneAt).length;
  const lede =
    view === "week"
      ? { title: selected === today ? "Today" : longDate(selected), detail: dayTasks.length === 0 ? undefined : mineLeft > 0 ? `${mineLeft} of these ${mineLeft === 1 ? "is" : "are"} yours to do.` : "Nothing left for you on this day." }
      : view === "repeating"
        ? { title: "What comes round again", detail: "Anyone can propose one. It only starts when the person who would do it agrees." }
        : { title: "What people said they'd do", detail: "A plain record of each promise and where it stands." };

  const header = (
    <View style={readable}>
      <View className="px-margin pb-stack pt-stack">
        <SegmentedControl
          options={[
            { label: "Week", value: "week" },
            { label: "Repeating", value: "repeating" },
            { label: "Promises", value: "promises" },
          ]}
          value={view}
          onChange={setView}
        />
      </View>
      {view === "week" ? (
        <View className="flex-row items-center px-[4px] pb-stack pt-stack">
          <Pressable accessibilityRole="button" accessibilityLabel="Earlier week" onPress={() => setDay(L.shiftDay(selected, -7))} className="h-[64px] w-[36px] items-center justify-center active:opacity-60">
            <Icon name="chevron.left" size={20} />
          </Pressable>
          <View className="flex-1 flex-row" accessibilityRole="tablist">
            {week.map((key) => {
              const on = key === selected;
              const isToday = key === today;
              const has = tasks.some((t) => t.day === key && t.assigneeId === me.id && t.status === "agreed" && !t.doneAt);
              // Something is scheduled for the house that day, whoever it is with.
              const any = tasks.some((t) => t.day === key && t.status === "agreed");
              return (
                <Pressable
                  key={key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${weekdayName(key)} ${dayNumber(key)}${has ? ", something of yours is due" : any ? ", something is scheduled" : ""}`}
                  onPress={() => {
                    tick();
                    setDay(key);
                  }}
                  className="min-h-[64px] flex-1 items-center justify-center gap-inline active:opacity-70"
                >
                  <Text className={cn("text-[13px] leading-[18px]", isToday ? "font-semibold text-accent" : "text-label")}>{weekdayLetter(key)}</Text>
                  <View className={cn("h-[36px] w-[36px] items-center justify-center rounded-control", on ? "bg-primary" : isToday && "border-hairline border-accent")}>
                    <Text style={{ fontFamily: display.bold, fontSize: 17, color: on ? c.primaryForeground : c.foreground, fontVariant: ["tabular-nums"] }}>{dayNumber(key)}</Text>
                  </View>
                  <View style={{ width: has ? 14 : 5, height: 5, borderRadius: 3, backgroundColor: has ? c.accent : any ? c.mutedForeground : "transparent" }} />
                </Pressable>
              );
            })}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Later week" onPress={() => setDay(L.shiftDay(selected, 7))} className="h-[64px] w-[36px] items-center justify-center active:opacity-60">
            <Icon name="chevron.right" size={20} />
          </Pressable>
        </View>
      ) : null}
      {view === "week" ? (
        <View className="flex-row items-center gap-inset px-margin pb-stack">
          <View className="flex-row items-center gap-[6px]">
            <View style={{ width: 14, height: 5, borderRadius: 3, backgroundColor: c.accent }} />
            <Text className="text-[13px] leading-[18px] text-label">Yours to do</Text>
          </View>
          <View className="flex-row items-center gap-[6px]">
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.mutedForeground }} />
            <Text className="text-[13px] leading-[18px] text-label">Something scheduled</Text>
          </View>
        </View>
      ) : null}
      <Lede detail={lede.detail}>{lede.title}</Lede>
    </View>
  );

  const empty = (
    <View style={readable} className="items-start gap-item px-margin pb-group">
      <Text className="text-[15px] leading-[21px] text-muted-foreground">
        {view === "week"
          ? "Nothing is planned for this day. Add something for yourself, or suggest it to someone."
          : view === "repeating"
            ? "Nothing repeats yet. Bins, the bathroom, the shared shop: set it once and it comes round by itself."
            : "Promises people make to the house, and whether they were kept, will show here."}
      </Text>
      <Button onPress={action.onPress}>{view === "promises" ? "Make a promise" : view === "week" ? "Add a responsibility" : "Propose one"}</Button>
    </View>
  );

  const SETTLE = { kept: "kept", missed: "not having happened", open: "still open" } as const;

  const renderTask = (t: Task) => {
    const st = L.taskState(t, today);
    const isMine = t.assigneeId === me.id;
    const tpl = template(t.templateId);
    const rhythm = tpl ? repeatLabel(tpl.repeat, tpl.startDay) : undefined;
    const done = st === "done";
    const asked = L.pendingHandover(s, t.id);
    // The last change that took effect, so a moved or handed-over task says where it came from.
    const last = L.taskTrail(s, t.id).filter((c) => c.decision === "accepted").pop();
    const came = last ? (last.kind === "move" ? `Moved from ${soft(nearDay(last.fromDay, today))}` : `Taken over from ${first(last.fromAssigneeId).replace("You", "you")}`) : undefined;
    const plain = [isMine ? "Yours" : first(t.assigneeId), rhythm ?? "One-off", came].filter(Boolean).join(" · ");
    let note: string | undefined = plain;
    if (st === "suggested") note = isMine ? `${first(t.proposedBy)} suggests this for you` : `${first(t.proposedBy)} suggested it. Waiting for ${first(t.assigneeId).toLowerCase() === "you" ? "you" : first(t.assigneeId)}.`;
    else if (st === "declined") note = `${first(t.assigneeId)} can't take this one`;
    else if (asked && !done) note = asked.toAssigneeId === me.id ? `${first(t.assigneeId)} asks you to take this over. It stays with ${first(t.assigneeId)} until you answer.` : `${isMine ? "You've" : `${first(t.assigneeId)} has`} asked ${first(asked.toAssigneeId).replace("You", "you")} to take it. Still ${isMine ? "yours" : `${first(t.assigneeId)}'s`} until then.`;

    return (
      <View style={readable} className={cn("min-h-[60px] flex-row items-center gap-inline py-stack pr-[8px]", isMine && st !== "suggested" ? "pl-[10px]" : "pl-margin")}>
        {isMine && (st === "open" || st === "done" || st === "notDone") ? (
          <Check
            done={done}
            label={t.title}
            onPress={() => {
              tick();
              act((x) => L.toggleTask(x, t.id, me.id, Date.now()));
            }}
          />
        ) : (
          <View className="mr-stack" style={{ opacity: st === "suggested" || st === "declined" ? 0.5 : 1 }}>
            <Avatar user={user(t.assigneeId)} />
          </View>
        )}
        <View className="flex-1 gap-inline">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t.title}. Open its history`}
            onPress={() => router.push({ pathname: "/task/[id]", params: { id: t.id } })}
            className="min-h-[44px] justify-center gap-inline active:opacity-60"
          >
            <Text className={cn("text-[17px] leading-[22px]", done || st === "declined" ? "text-muted-foreground" : "text-foreground")}>{t.title}</Text>
            {note ? (
              <View className="flex-row items-center gap-inline">
                {note === plain && rhythm ? <Icon name="repeat" size={14} /> : null}
                <Text className="flex-1 text-[13px] leading-[18px] text-label">{note}</Text>
              </View>
            ) : null}
          </Pressable>
          {st === "suggested" && isMine ? (
            <View className="pt-stack">
              <Answer
                subject={t.title}
                yes="Accept"
                no="Not now"
                onYes={() => change("It's yours. Thank you.", (x) => L.answerTask(x, t.id, me.id, true))}
                onNo={() => change("Declined", (x) => L.answerTask(x, t.id, me.id, false))}
              />
            </View>
          ) : null}
          {asked?.toAssigneeId === me.id && !t.doneAt ? (
            <View className="pt-stack">
              <Answer
                subject={t.title}
                yes="Take it"
                no="Not now"
                onYes={() => record("It's yours now", (x) => L.answerHandover(x, t.id, me.id, true, Date.now()))}
                onNo={() => record(`It stays with ${first(t.assigneeId)}`, (x) => L.answerHandover(x, t.id, me.id, false, Date.now()))}
              />
            </View>
          ) : null}
          {st === "declined" ? (
            <View className="flex-row gap-stack pt-stack">
              <Button variant="tinted" accessibilityLabel={`I'll do it: ${t.title}`} onPress={() => change("It's yours. Thank you.", (x) => L.claimTask(x, t.id, me.id))}>
                I'll do it
              </Button>
              {t.proposedBy === me.id ? (
                <Button variant="ghost" accessibilityLabel={`Remove: ${t.title}`} onPress={() => change("Removed", (x) => L.withdrawTask(x, t.id, me.id))}>
                  Remove
                </Button>
              ) : null}
            </View>
          ) : null}
        </View>
        {done && !isMine ? (
          <Appreciate
            on={Boolean(t.appreciatedBy?.includes(me.id))}
            label={`Appreciate ${first(t.assigneeId)} for ${t.title}`}
            onPress={() => {
              tick();
              act((x) => L.toggleAppreciation(x, t.id, me.id));
            }}
          />
        ) : done ? (
          <View className="pr-[12px]">
            <Status tone="success">Done</Status>
          </View>
        ) : st === "notDone" && !isMine ? (
          <Text className="pr-[12px] text-[15px] text-muted-foreground">Not done</Text>
        ) : st === "suggested" && !isMine && t.proposedBy === me.id ? (
          <Button variant="ghost" accessibilityLabel={`Take back: ${t.title}`} onPress={() => change("Suggestion taken back", (x) => L.withdrawTask(x, t.id, me.id))}>
            Take back
          </Button>
        ) : isMine && (st === "open" || st === "notDone") ? (
          <View className="pr-[12px]">
            <MenuButton
              label="Change"
              actions={[
                { label: "See its history", onPress: () => router.push({ pathname: "/task/[id]", params: { id: t.id } }) },
                { label: "Move to another day", onPress: () => add("move", { id: t.id }) },
                asked
                  ? { label: "Stop asking", onPress: () => change("It stays yours", (x) => L.cancelHandover(x, t.id, me.id, Date.now())) }
                  : { label: "Ask someone to take it", onPress: () => add("handover", { id: t.id }) },
                ...(!t.templateId && t.proposedBy === me.id ? [{ label: "Remove", destructive: true, onPress: () => change("Removed", (x) => L.withdrawTask(x, t.id, me.id)) }] : []),
              ]}
            />
          </View>
        ) : null}
      </View>
    );
  };

  const renderTemplate = (t: Template) => {
    const isMine = t.assigneeId === me.id;
    const waiting = t.status === "proposed";
    return (
      <View style={readable} className="min-h-[64px] flex-row items-center gap-item py-stack pl-margin pr-[8px]">
        <View style={{ opacity: t.status === "agreed" ? 1 : 0.5 }}>
          <Avatar user={user(t.assigneeId)} />
        </View>
        <View className="flex-1 gap-inline">
          <Text className={cn("text-[17px] leading-[22px]", t.status === "declined" ? "text-muted-foreground" : "text-foreground")}>{t.title}</Text>
          <Text className="text-[13px] leading-[18px] text-label">
            {repeatLabel(t.repeat, t.startDay)}
            {waiting ? (isMine ? `. ${first(t.proposedBy)} proposes this for you.` : `. Proposed by ${first(t.proposedBy).replace("You", "you")}, waiting for ${first(t.assigneeId)}.`) : t.status === "declined" ? `. ${first(t.assigneeId)} declined.` : `. ${first(t.assigneeId)}`}
          </Text>
          {waiting && isMine ? (
            <View className="pt-stack">
              <Answer
                subject={t.title}
                yes="Agree"
                no="Not now"
                onYes={() => change("Agreed. It's in your week from now on.", (x) => L.answerTemplate(x, t.id, me.id, true, Date.now()))}
                onNo={() => change("Declined. Nothing was scheduled.", (x) => L.answerTemplate(x, t.id, me.id, false, Date.now()))}
              />
            </View>
          ) : null}
        </View>
        {t.status === "agreed" && isMine ? (
          <View className="pr-[12px]">
            <MenuButton label="Change" actions={[{ label: "Stop repeating", destructive: true, onPress: () => change("Stopped. What you've done stays in your history.", (x) => L.endTemplate(x, t.id, me.id, Date.now())) }]} />
          </View>
        ) : t.status !== "agreed" && t.proposedBy === me.id ? (
          <Button variant="ghost" accessibilityLabel={`Take back: ${t.title}`} onPress={() => change("Proposal taken back", (x) => L.endTemplate(x, t.id, me.id, Date.now()))}>
            Take back
          </Button>
        ) : null}
      </View>
    );
  };

  const renderPromise = (p: Commitment) => {
    const st = L.commitmentState(p, today);
    const isMine = p.userId === me.id;
    const closed = st === "kept" || st === "missed";
    // A disagreement is settled by the two people in it: the promise's owner and whoever disagreed.
    const involved = isMine || p.disputedBy === me.id;
    const settle = (outcome: "kept" | "missed" | "open") => {
      const agreed = p.resolution && p.resolution.byId !== me.id && p.resolution.outcome === outcome;
      record(agreed ? "Settled between you" : "Suggested. It applies when you both agree.", (x) => L.settleCommitmentDispute(x, p.id, me.id, outcome, Date.now()));
    };
    const detail =
      st === "kept"
        ? `Kept ${soft(nearDay(L.dayKey(p.keptAt ?? 0), today))}`
        : st === "missed"
          ? `Was for ${soft(nearDay(p.due, today))}. Recorded ${soft(nearDay(L.dayKey(p.missedAt ?? 0), today))}.`
          : st === "renegotiation"
            ? `For ${soft(nearDay(p.due, today))}. Asks for ${soft(nearDay(p.renegotiation?.due ?? p.due, today))}.`
            : st === "renegotiated"
              ? `Moved by agreement to ${soft(nearDay(p.due, today))}`
              : st === "disputed"
                ? p.keptAt
                  ? `${first(p.disputedBy ?? "")} ${p.disputedBy === me.id ? "don't" : "doesn't"} agree it was kept`
                  : `${first(p.disputedBy ?? "")} didn't agree to a new day`
                : `For ${soft(nearDay(p.due, today))}`;
    return (
      <View style={readable} className={cn("min-h-[64px] flex-row items-center gap-inline py-stack pr-[8px]", isMine && !p.missedAt ? "pl-[10px]" : "pl-margin")}>
        {isMine && !p.missedAt ? (
          <Check
            done={Boolean(p.keptAt)}
            label={`Kept: ${p.text}`}
            onPress={() => change(p.keptAt ? "Marked as not kept yet" : "Promise kept", (x) => L.setCommitmentKept(x, p.id, me.id, !p.keptAt, Date.now()))}
          />
        ) : (
          <View className="mr-stack">
            <Avatar user={user(p.userId)} />
          </View>
        )}
        <View className="flex-1 gap-inline">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${p.text}. Open its history`}
            onPress={() => router.push({ pathname: "/promise/[id]", params: { id: p.id } })}
            className="min-h-[44px] justify-center gap-inline active:opacity-60"
          >
            <Text className={cn("text-[17px] leading-[22px]", closed ? "text-muted-foreground" : "text-foreground")}>{p.text}</Text>
            <Text className="text-[13px] leading-[18px] text-label">
              {isMine ? "Yours" : first(p.userId)} · {detail}
            </Text>
            {st === "open" ? null : <Status tone={PROMISE[st].tone}>{PROMISE[st].label}</Status>}
          </Pressable>
          {st === "renegotiation" && !isMine ? (
            <View className="pt-stack">
              <Answer
                subject={p.text}
                yes="That's fine"
                no="I don't agree"
                onYes={() => record("Moved", (x) => L.answerCommitmentChange(x, p.id, me.id, true, Date.now()))}
                onNo={() => record("Marked as not agreed", (x) => L.answerCommitmentChange(x, p.id, me.id, false, Date.now()))}
              />
            </View>
          ) : null}
          {st === "disputed" && p.resolution ? (
            <Text className="text-[13px] leading-[18px] text-label">
              {p.resolution.byId === me.id ? "You suggest" : `${first(p.resolution.byId)} suggests`} recording it as {SETTLE[p.resolution.outcome]}.{" "}
              {p.resolution.byId === me.id ? `Waiting for ${first(isMine ? (p.disputedBy ?? "") : p.userId)}.` : involved ? "It applies if you agree." : ""}
            </Text>
          ) : null}
          {st === "disputed" && involved ? (
            <View className="flex-row flex-wrap items-center gap-stack pt-stack">
              {p.resolution && p.resolution.byId !== me.id ? (
                <Button variant="tinted" accessibilityLabel={`Agree: ${p.text}`} onPress={() => settle(p.resolution!.outcome)}>
                  Agree
                </Button>
              ) : null}
              <MenuButton
                label={p.resolution ? "Suggest something else" : "Suggest how to settle it"}
                actions={(["kept", "missed", "open"] as const)
                  .filter((o) => o !== p.resolution?.outcome)
                  .map((o) => ({ label: `Record it as ${SETTLE[o]}`, onPress: () => settle(o) }))}
              />
            </View>
          ) : null}
        </View>
        {isMine && !p.keptAt && st !== "disputed" ? (
          <View className="pr-[12px]">
            <MenuButton
              label="Change"
              actions={
                p.missedAt
                  ? [{ label: "It's still on", onPress: () => change("Open again", (x) => L.setCommitmentMissed(x, p.id, me.id, false, Date.now())) }]
                  : [
                      p.renegotiation
                        ? { label: "Stop asking for a new day", onPress: () => change("Request taken back", (x) => L.cancelCommitmentChange(x, p.id, me.id, Date.now())) }
                        : { label: "Ask for a new day", onPress: () => add("newday", { id: p.id }) },
                      { label: "It didn't happen", onPress: () => change("Recorded as missed", (x) => L.setCommitmentMissed(x, p.id, me.id, true, Date.now())) },
                    ]
              }
            />
          </View>
        ) : !isMine && st === "kept" ? (
          <View className="pr-[12px]">
            <MenuButton label="More" actions={[{ label: "I don't agree it was kept", onPress: () => record("Marked as disputed", (x) => L.disputeCommitment(x, p.id, me.id, Date.now())) }]} />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <>
      <HeaderActions actions={[action]} />
      <FlatList
        style={{ flex: 1, backgroundColor: c.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: bottom }}
        data={rows}
        keyExtractor={(r) => r.key}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={() => (
          <View style={readable}>
            <Line inset={20 + 36 + 12} />
          </View>
        )}
        // Rows that open a menu must sit above the rows after them.
        CellRendererComponent={({ children, index, style, ...rest }) => (
          <View style={[style, { zIndex: rows.length - index }]} {...rest}>
            {children}
          </View>
        )}
        renderItem={({ item }) => (item.task ? renderTask(item.task) : item.template ? renderTemplate(item.template) : renderPromise(item.promise!))}
      />
    </>
  );
}
