import { router } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { openAdd } from "@/components/hb/actions";
import { Text } from "@/components/hb/Text";
import { Answer, Avatar, Check, Fab, Menu, type MenuAction, NoHouse, Status, useChange } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { firstName, nearDay, soft } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import { PROMISE_STATE } from "@/lib/homebase/offerText";
import type { Commitment } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { useDepth, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const SETTLE = { kept: "kept", missed: "not having happened", open: "still open" } as const;

/** What people said they'd do, and where each promise stands. A plain record: nothing is counted against anyone. */
export default function Promises() {
  const { s, me, household, hid, today } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const depth = useDepth();
  const { change, record } = useChange();

  if (!household) return <NoHouse />;

  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const first = (id: string) => (id === me.id ? "You" : firstName(user(id).name));
  const rank: Record<L.CommitmentState, number> = { renegotiation: 0, disputed: 0, overdue: 1, open: 1, renegotiated: 1, kept: 2, missed: 2 };
  const promises = L.scoped(s.commitments, hid).sort((a, b) => {
    const [ra, rb] = [rank[L.commitmentState(a, today)], rank[L.commitmentState(b, today)]];
    if (ra !== rb) return ra - rb;
    return ra === 2 ? (b.keptAt ?? b.missedAt ?? 0) - (a.keptAt ?? a.missedAt ?? 0) : a.due.localeCompare(b.due);
  });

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
        ? `kept ${soft(nearDay(L.dayKey(p.keptAt ?? 0), today))}`
        : st === "missed"
          ? `was for ${soft(nearDay(p.due, today))}, recorded ${soft(nearDay(L.dayKey(p.missedAt ?? 0), today))}`
          : st === "renegotiation"
            ? `for ${soft(nearDay(p.due, today))}, asks for ${soft(nearDay(p.renegotiation?.due ?? p.due, today))}`
            : st === "renegotiated"
              ? `moved by agreement to ${soft(nearDay(p.due, today))}`
              : st === "disputed"
                ? p.keptAt
                  ? `${first(p.disputedBy ?? "")} ${p.disputedBy === me.id ? "don't" : "doesn't"} agree it was kept`
                  : `${first(p.disputedBy ?? "")} didn't agree to a new day`
                : `for ${soft(nearDay(p.due, today))}`;
    const menu: MenuAction[] = [{ label: "See its history", onPress: () => router.push({ pathname: "/promise/[id]", params: { id: p.id } }) }];
    if (isMine && !p.keptAt && st !== "disputed") {
      if (p.missedAt) menu.push({ label: "It's still on", onPress: () => change("Open again", (x) => L.setCommitmentMissed(x, p.id, me.id, false, Date.now())) });
      else {
        menu.push(
          p.renegotiation
            ? { label: "Stop asking for a new day", onPress: () => change("Request taken back", (x) => L.cancelCommitmentChange(x, p.id, me.id, Date.now())) }
            : { label: "Ask for a new day", onPress: () => openAdd("newday", { id: p.id }) },
        );
        menu.push({ label: "It didn't happen", onPress: () => change("Recorded as missed", (x) => L.setCommitmentMissed(x, p.id, me.id, true, Date.now())) });
      }
    } else if (!isMine && st === "kept") {
      menu.push({ label: "I don't agree it was kept", onPress: () => record("Marked as disputed", (x) => L.disputeCommitment(x, p.id, me.id, Date.now())) });
    }
    return (
      <View style={[readable, depth]} className="mx-inset rounded-card bg-card">
        <View className={cn("min-h-[64px] flex-row items-center pr-[2px]", isMine && !p.missedAt ? "pl-[6px]" : "pl-inset")}>
          {isMine && !p.missedAt ? (
            <Check shape="round" done={Boolean(p.keptAt)} label={`Kept: ${p.text}`} onPress={() => change(p.keptAt ? "Marked as not kept yet" : "Promise kept", (x) => L.setCommitmentKept(x, p.id, me.id, !p.keptAt, Date.now()))} />
          ) : (
            <View className="mr-item">
              <Avatar user={user(p.userId)} size={32} />
            </View>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={`${p.text}. Open its history`} onPress={() => router.push({ pathname: "/promise/[id]", params: { id: p.id } })} className="min-h-[64px] flex-1 justify-center gap-[2px] py-stack pl-inline active:opacity-60">
            <Text className={cn("text-[17px] leading-[22px]", closed ? "text-muted-foreground" : "font-semibold text-foreground")}>{p.text}</Text>
            <Text className="text-[13px] leading-[18px] text-label">
              {first(p.userId)} · {detail}
            </Text>
            {st === "open" ? null : <Status tone={PROMISE_STATE[st].tone}>{PROMISE_STATE[st].label}</Status>}
          </Pressable>
          <Menu label={`More for ${p.text}`} actions={menu} color={c.mutedForeground} />
        </View>
        {st === "renegotiation" && !isMine ? (
          <View className="px-inset pb-inset">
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
          <Text className="px-inset pb-item text-[13px] leading-[18px] text-label">
            {p.resolution.byId === me.id ? "You suggest" : `${first(p.resolution.byId)} suggests`} recording it as {SETTLE[p.resolution.outcome]}.{" "}
            {p.resolution.byId === me.id ? `Waiting for ${first(isMine ? (p.disputedBy ?? "") : p.userId)}.` : involved ? "It applies if you agree." : ""}
          </Text>
        ) : null}
        {st === "disputed" && involved ? (
          <View className="flex-row flex-wrap items-center gap-stack px-inset pb-inset">
            {p.resolution && p.resolution.byId !== me.id ? (
              <Button accessibilityLabel={`Agree: ${p.text}`} onPress={() => settle(p.resolution!.outcome)}>
                Agree
              </Button>
            ) : null}
            {(["kept", "missed", "open"] as const)
              .filter((o) => o !== p.resolution?.outcome)
              .map((o) => (
                <Button key={o} variant="tinted" accessibilityLabel={`Suggest recording it as ${SETTLE[o]}: ${p.text}`} onPress={() => settle(o)}>
                  {`Suggest: ${SETTLE[o]}`}
                </Button>
              ))}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View className="flex-1 bg-background">
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 4, paddingBottom: insets.bottom + 96 }}
        data={promises}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={
          <View style={readable} className="px-margin pb-item">
            <Text className="text-[15px] leading-[21px] text-muted-foreground">What people said they'd do, and where each one stands. Overdue only means the day has passed.</Text>
          </View>
        }
        ListEmptyComponent={
          <View style={readable} className="items-start gap-item px-margin">
            <Text className="text-[15px] leading-[21px] text-muted-foreground">Promises people make to the house, and whether they were kept, will show here.</Text>
            <Button variant="tinted" onPress={() => openAdd("promise")}>
              Make a promise
            </Button>
          </View>
        }
        ItemSeparatorComponent={() => <View className="h-[8px]" />}
        renderItem={({ item }) => renderPromise(item)}
      />
      <View style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom }} pointerEvents="box-none">
        <View style={{ height: 72 }} pointerEvents="box-none">
          <Fab label="New promise" onPress={() => openAdd("promise")} />
        </View>
      </View>
    </View>
  );
}
