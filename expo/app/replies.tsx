import { router } from "expo-router";
import type { ReactNode } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/hb/Text";
import { Answer, Avatar, Icon, NoHouse, useChange } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { firstName, nearDay, repeatLabel, soft } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import type { User } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { useDepth, useThemeColors } from "@/lib/theme";

const SETTLE = { kept: "kept", missed: "not having happened", open: "still open" } as const;

/** One thing waiting for your answer: who it is with, what it is, and how to answer. */
function Ask({ user, title, detail, children, onPress }: { user: User; title: string; detail: string; children?: ReactNode; onPress?: () => void }) {
  const depth = useDepth();
  const body = (
    <>
      <Avatar user={user} size={40} />
      <View className="flex-1 gap-inline">
        <Text className="text-[13px] leading-[18px] text-label">{detail}</Text>
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{title}</Text>
        {children ? <View className="pt-stack">{children}</View> : null}
      </View>
      {onPress ? <Icon name="chevron.right" size={20} /> : null}
    </>
  );
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} className="mx-inset min-h-[72px] flex-row items-center gap-item rounded-card bg-card p-inset active:opacity-70" style={depth}>
        {body}
      </Pressable>
    );
  }
  return (
    <View className="mx-inset flex-row gap-item rounded-card bg-card p-inset" style={depth}>
      {body}
    </View>
  );
}

/** Everything that is waiting for your answer in this household, each with its own way to answer. */
export default function Replies() {
  const { s, me, household, hid, today } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const { change, record } = useChange();

  if (!household) return <NoHouse />;

  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const first = (id: string) => firstName(user(id).name);
  const waiting = L.waitingOn(s, hid, me.id);

  const render = (w: L.Waiting) => {
    if (w.kind === "task") {
      return (
        <Ask user={user(w.task.proposedBy)} detail={`${first(w.task.proposedBy)} suggests this for you, ${soft(nearDay(w.task.day, today))}`} title={w.task.title}>
          <Answer
            subject={w.task.title}
            yes="Accept"
            no="Not now"
            onYes={() => change("It's yours. Thank you.", (x) => L.answerTask(x, w.task.id, me.id, true))}
            onNo={() => change(`${first(w.task.proposedBy)} will see you can't take it`, (x) => L.answerTask(x, w.task.id, me.id, false))}
          />
        </Ask>
      );
    }
    if (w.kind === "handover") {
      return (
        <Ask user={user(w.task.assigneeId)} detail={`${first(w.task.assigneeId)} asks you to take this over, ${soft(nearDay(w.task.day, today))}`} title={w.task.title}>
          <Answer
            subject={w.task.title}
            yes="Take it"
            no="Not now"
            onYes={() => record("It's yours now", (x) => L.answerHandover(x, w.task.id, me.id, true, Date.now()))}
            onNo={() => record(`It stays with ${first(w.task.assigneeId)}`, (x) => L.answerHandover(x, w.task.id, me.id, false, Date.now()))}
          />
        </Ask>
      );
    }
    if (w.kind === "template") {
      return (
        <Ask user={user(w.template.proposedBy)} detail={`${first(w.template.proposedBy)} proposes you take this on, ${soft(repeatLabel(w.template.repeat, w.template.startDay))}`} title={w.template.title}>
          <Answer
            subject={w.template.title}
            yes="Agree"
            no="Not now"
            onYes={() => change("Agreed. It's in your week from now on.", (x) => L.answerTemplate(x, w.template.id, me.id, true, Date.now()))}
            onNo={() => change("Declined. Nothing was scheduled.", (x) => L.answerTemplate(x, w.template.id, me.id, false, Date.now()))}
          />
        </Ask>
      );
    }
    if (w.kind === "newday") {
      return (
        <Ask user={user(w.commitment.userId)} detail={`${first(w.commitment.userId)} asks to move a promise to ${soft(nearDay(w.commitment.renegotiation?.due ?? w.commitment.due, today))}`} title={w.commitment.text}>
          <Answer
            subject={w.commitment.text}
            yes="That's fine"
            no="I don't agree"
            onYes={() => record("Moved", (x) => L.answerCommitmentChange(x, w.commitment.id, me.id, true, Date.now()))}
            onNo={() => record("Marked as not agreed", (x) => L.answerCommitmentChange(x, w.commitment.id, me.id, false, Date.now()))}
          />
        </Ask>
      );
    }
    if (w.kind === "settle") {
      const p = w.commitment;
      const r = p.resolution!;
      return (
        <Ask user={user(r.byId)} detail={`${first(r.byId)} suggests recording this promise as ${SETTLE[r.outcome]}`} title={p.text}>
          <View className="flex-row flex-wrap gap-stack">
            <Button accessibilityLabel={`Agree: ${p.text}`} onPress={() => record("Settled between you", (x) => L.settleCommitmentDispute(x, p.id, me.id, r.outcome, Date.now()))}>
              Agree
            </Button>
            <Button variant="quiet" accessibilityLabel={`Open the promise: ${p.text}`} onPress={() => router.push({ pathname: "/promise/[id]", params: { id: p.id } })}>
              See the promise
            </Button>
          </View>
        </Ask>
      );
    }
    if (w.kind === "proposal") {
      return (
        <Ask
          user={user(w.proposal.fromId)}
          detail={`${first(w.proposal.fromId)} proposes ${w.proposal.clauseId ? "a change to the agreement" : "an addition to the agreement"}`}
          title={w.proposal.title}
          onPress={() => router.push({ pathname: "/proposal/[id]", params: { id: w.proposal.id } })}
        />
      );
    }
    if (w.kind === "sign") return <Ask user={me} detail="The agreement is waiting for your approval" title={`Version ${w.agreement.version}.0`} onPress={() => router.push("/agreement")} />;
    const other = w.offer.fromId === me.id ? (w.offer.takenBy ?? me.id) : w.offer.fromId;
    const detail =
      w.kind === "terms"
        ? `${first(L.pendingNegotiation(w.offer)?.byId ?? w.offer.fromId)} asks to change what you agreed`
        : w.kind === "reward"
          ? `${first(w.offer.takenBy ?? me.id)} did the task. Your part: ${w.offer.reward}`
          : w.kind === "receipt"
            ? `${first(w.offer.fromId)} says you've had: ${w.offer.reward}`
            : "You two don't agree on this yet";
    return <Ask user={user(other)} detail={detail} title={w.offer.title} onPress={() => router.push({ pathname: "/offer/[id]", params: { id: w.offer.id } })} />;
  };

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={[readable, { paddingTop: 4, paddingBottom: insets.bottom + 32, gap: 12 }]}
      data={waiting}
      keyExtractor={(w) => w.key}
      ListHeaderComponent={
        waiting.length ? (
          <Text className="px-margin pb-inline text-[15px] leading-[21px] text-muted-foreground">
            {waiting.length === 1 ? "One thing is waiting for your answer." : `${waiting.length} things are waiting for your answer.`} Nothing changes until you reply.
          </Text>
        ) : undefined
      }
      ListEmptyComponent={
        <View className="items-start gap-item px-margin">
          <Text className="text-[15px] leading-[21px] text-muted-foreground">Nothing is waiting for you. Requests from the people you live with will show here.</Text>
          <Button variant="tinted" onPress={() => router.back()}>
            Back to Today
          </Button>
        </View>
      }
      renderItem={({ item }) => render(item)}
    />
  );
}
