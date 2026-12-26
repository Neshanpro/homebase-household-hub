import { router, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Answer, Avatar, Line, Panel, SectionTitle, Status } from "@/components/hb/ui";
import { EmptyState } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { success, tick } from "@/lib/haptics";
import { dayMonth, firstName, nearDay, soft } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import { OFFER_STATE } from "@/lib/homebase/offerText";
import { act } from "@/lib/homebase/store";
import type { OfferOutcome, State, User } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

const OUTCOME: Record<OfferOutcome, string> = {
  received: "the reward was received",
  giveAgain: "the reward is given again",
  termsStand: "the agreed terms stand",
  calledOff: "the agreement is called off",
};

function Term({ label, children, was }: { label: string; children: string; was?: string }) {
  return (
    <View className="min-h-[48px] flex-row gap-item px-margin py-item">
      <Text className="w-[88px] text-[15px] leading-[22px] text-muted-foreground">{label}</Text>
      <View className="flex-1">
        <Text className="text-[17px] leading-[22px] text-foreground">{children}</Text>
        {was ? <Text className="text-[13px] leading-[18px] text-label">{was}</Text> : null}
      </View>
    </View>
  );
}

/** One party and their side of the agreement. */
function Party({ user, you, part, state, done }: { user: User; you: boolean; part: [you: string, they: string]; state: string; done: boolean }) {
  return (
    <View className="min-h-[64px] flex-row items-center gap-item px-margin py-stack">
      <Avatar user={user} size={40} />
      <View className="flex-1">
        <Text className="text-[17px] leading-[22px] text-foreground">
          <Text className="font-semibold">{you ? "You" : firstName(user.name)}</Text> {you ? part[0] : part[1]}
        </Text>
        <Text className="text-[13px] leading-[18px] text-label">{state}</Text>
      </View>
      {done ? <Status tone="success">Done</Status> : null}
    </View>
  );
}

export default function OfferScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, me, household, hid, today } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();

  const o = s.offers.find((x) => x.id === id && x.householdId === hid);
  if (!o || !household) {
    return (
      <View className="flex-1 bg-background">
        <EmptyState systemImage="gift" title="This offer isn't here any more" description="It may have been withdrawn, or it belongs to another household." action={{ label: "Go back", onPress: () => router.back() }} />
      </View>
    );
  }

  const st = L.offerState(o);
  const from = s.users.find((u) => u.id === o.fromId)!;
  const taker = o.takenBy ? s.users.find((u) => u.id === o.takenBy) : undefined;
  const iOffered = o.fromId === me.id;
  const iAccepted = o.takenBy === me.id;
  const party = iOffered || iAccepted;
  const other = iOffered ? taker : from;
  const otherName = other ? firstName(other.name) : "them";
  const r = L.pendingNegotiation(o);
  const dispute = L.openDispute(o);
  const mine = dispute ? L.lastResponse(dispute, me.id) : undefined;
  const theirs = dispute ? L.lastResponse(dispute, iOffered ? o.takenBy : o.fromId) : undefined;
  // Their latest suggestion is one I have not answered.
  const waitingMe = Boolean(party && theirs && (!mine || theirs.at > mine.at));
  const name = (id: string | undefined) => (id === me.id ? "you" : firstName(s.users.find((u) => u.id === id)?.name ?? ""));
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const askedBy = r ? firstName(s.users.find((u) => u.id === r.byId)?.name ?? "") : "";

  const run = (message: string, fn: (x: State) => State, firm = false) => {
    if (firm) success();
    else tick();
    const { undo, changed } = act(fn);
    if (changed) toast.show({ message, action: { label: "Undo", onPress: undo } });
  };
  // An answer given to someone else goes on the record as it is: it is not offered an Undo that would erase it.
  const record = (message: string, fn: (x: State) => State, _firm?: boolean) => {
    tick();
    if (act(fn).changed) toast.show({ message });
  };
  const terms = () => router.push({ pathname: "/add", params: { kind: "terms", id: o.id } });

  // The whole record, oldest first: every request, every answer, and who gave it.
  const facts: [string, number | undefined][] = [
    ["Offered", o.createdAt],
    ["Accepted", o.takenAt],
    ["Task done", o.doneAt],
    ["Reward given", o.deliveredAt],
    ["Marked as not received", o.receiptRefusedAt],
    ["Reward received", o.receivedAt],
  ];
  for (const n of o.negotiations) {
    facts.push([`${cap(name(n.byId))} asked to ${n.release ? "call it off" : "change the terms"}`, n.at]);
    if (n.decision === "accepted") facts.push([n.release ? `Called off, agreed by ${name(n.responderId)}` : "Terms changed by agreement", n.decidedAt]);
    if (n.decision === "declined") facts.push([`${cap(name(n.responderId))} didn't agree to the change`, n.decidedAt]);
    if (n.decision === "withdrawn") facts.push([`${cap(name(n.responderId))} took the request back`, n.decidedAt]);
  }
  for (const d of o.disputes) {
    for (const x of d.responses) facts.push([`${cap(name(x.userId))} suggested: ${OUTCOME[x.outcome]}`, x.at]);
    if (d.outcome) facts.push([`Settled by both: ${OUTCOME[d.outcome]}`, d.resolvedAt]);
  }
  const shown = facts.filter((f): f is [string, number] => Boolean(f[1])).sort((a, b) => a[1] - b[1]);
  const first = o.acceptedTerms;
  const changed = first && (first.title !== o.title || first.description !== o.description || first.reward !== o.reward || first.deadline !== o.deadline);

  let actions: ReactNode = null;
  if (st === "open" && !iOffered) {
    actions = (
      <>
        <Text className="text-[15px] leading-[21px] text-foreground">
          By accepting, you agree to do this{o.deadline ? ` by ${soft(nearDay(o.deadline, today))}` : ""}. {o.reward ? `${firstName(from.name)} agrees to give you: ${o.reward}.` : `${firstName(from.name)} is asking a favour, with nothing in return.`} After that, the terms change only if you both agree.
        </Text>
        <Button className="min-h-[52px]" onPress={() => run(o.reward ? `Agreed. You do the task, ${firstName(from.name)} gives the reward.` : "Agreed. It's yours to do.", (x) => L.takeOffer(x, o.id, me.id, Date.now()), true)}>
          Accept these terms
        </Button>
      </>
    );
  } else if (st === "open") {
    actions = (
      <Button
        variant="quiet"
        onPress={() => {
          run("Offer withdrawn", (x) => L.withdrawOffer(x, o.id, me.id));
          router.back();
        }}
      >
        Withdraw this offer
      </Button>
    );
  } else if (party && st === "accepted") {
    actions = (
      <>
        {iAccepted ? (
          <Button className="min-h-[52px]" onPress={() => run(o.reward ? `Done. Over to ${otherName} for the reward.` : "Done. Thank you.", (x) => L.completeOffer(x, o.id, me.id, Date.now()), true)}>
            I've done the task
          </Button>
        ) : null}
        <Button variant="tinted" onPress={terms}>
          Ask to change the terms
        </Button>
        <Button variant="ghost" onPress={() => run(`Asked ${otherName}. It stays agreed unless they say yes.`, (x) => L.requestRenegotiation(x, o.id, me.id, "release", Date.now()))}>
          Ask to call it off
        </Button>
      </>
    );
  } else if (party && st === "rewardDue") {
    actions = (
      <>
        {iOffered ? (
          <Button className="min-h-[52px]" onPress={() => run(`Marked as given. ${otherName} can confirm.`, (x) => L.confirmDelivered(x, o.id, me.id, Date.now()), true)}>
            I've given the reward
          </Button>
        ) : (
          <Text className="text-[15px] leading-[21px] text-muted-foreground">You've done your part. {otherName} marks the reward as given, then you confirm it.</Text>
        )}
        <Button variant="tinted" onPress={terms}>
          Ask to change the reward
        </Button>
      </>
    );
  } else if (st === "delivered" && iAccepted) {
    actions = (
      <>
        <Text className="text-[15px] leading-[21px] text-foreground">{otherName} says you've had the reward. Did you get it?</Text>
        <Button className="min-h-[52px]" onPress={() => record("Confirmed. All settled.", (x) => L.answerReceipt(x, o.id, me.id, true, Date.now()), true)}>
          Yes, I received it
        </Button>
        <Button variant="quiet" onPress={() => record("Marked as not received", (x) => L.answerReceipt(x, o.id, me.id, false, Date.now()))}>
          Not received
        </Button>
      </>
    );
  } else if (st === "delivered" && iOffered) {
    actions = <Text className="text-[15px] leading-[21px] text-muted-foreground">Waiting for {otherName} to confirm they received it.</Text>;
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}>
      <View className="gap-item px-margin pt-inset">
        <Status tone={OFFER_STATE[st].tone}>{OFFER_STATE[st].label}</Status>
        <Text accessibilityRole="header" className="font-display-heavy text-[28px] leading-[34px] text-primary">
          {o.title}
        </Text>
        {o.description ? <Text className="text-[17px] leading-[24px] text-foreground">{o.description}</Text> : null}
      </View>

      {r && st === "renegotiating" ? (
        <View className="px-margin pt-group">
          <Panel className="gap-item">
            <Text className="font-display-semi text-[17px] leading-[22px] text-foreground">
              {r.byId === me.id ? "You've" : `${askedBy} has`} asked to {r.release ? "call this off" : "change the terms"}
            </Text>
            {r.release ? (
              <Text className="text-[15px] leading-[21px] text-foreground">If you both agree, the offer goes back to being open for anyone.</Text>
            ) : (
              <View className="gap-inline">
                {r.terms.title !== o.title ? <Text className="text-[15px] leading-[21px] text-foreground">Task: {r.terms.title}</Text> : null}
                {r.terms.description !== o.description ? <Text className="text-[15px] leading-[21px] text-foreground">Details: {r.terms.description ?? "none"}</Text> : null}
                {r.terms.reward !== o.reward ? <Text className="text-[15px] leading-[21px] text-foreground">In return: {r.terms.reward ?? "nothing"}</Text> : null}
                {r.terms.deadline !== o.deadline ? <Text className="text-[15px] leading-[21px] text-foreground">By: {r.terms.deadline ? nearDay(r.terms.deadline, today) : "no set day"}</Text> : null}
              </View>
            )}
            {!party ? null : r.byId === me.id ? (
              <View className="flex-row items-center gap-item">
                <Text className="flex-1 text-[13px] leading-[18px] text-label">Waiting for {otherName}. Until then, what you agreed stands.</Text>
                <Button variant="quiet" onPress={() => run("Request taken back", (x) => L.cancelRenegotiation(x, o.id, me.id, Date.now()))}>
                  Take back
                </Button>
              </View>
            ) : (
              <Answer
                subject="the change"
                yes="Agree"
                no="Don't agree"
                onYes={() => record(r.release ? "Called off. It's open again." : "Agreed. The new terms apply.", (x) => L.answerRenegotiation(x, o.id, me.id, true, Date.now()))}
                onNo={() => record("Not agreed. What you agreed before stands.", (x) => L.answerRenegotiation(x, o.id, me.id, false, Date.now()))}
              />
            )}
          </Panel>
        </View>
      ) : null}

      {st === "disputed" ? (
        <View className="px-margin pt-group">
          <Panel className="gap-item">
            <Text className="font-display-semi text-[17px] leading-[22px] text-foreground">{party ? "You two don't agree on this yet" : `${firstName(from.name)} and ${taker ? firstName(taker.name) : ""} don't agree on this yet`}</Text>
            <Text className="text-[15px] leading-[21px] text-foreground">
              {dispute?.reason === "notReceived" ? "One says the reward was given, the other that it hasn't arrived." : "A change to the terms was asked for and not agreed."} It's between the two of {party ? "you" : "them"} to talk through. It is settled when one of {party ? "you" : "them"} suggests an outcome and the other agrees.
            </Text>
            {dispute?.responses.length ? (
              <Text className="text-[13px] leading-[18px] text-label">
                {waitingMe && theirs ? `${cap(name(theirs.userId))} suggests: ${OUTCOME[theirs.outcome]}. It applies if you agree.` : mine ? `You suggest: ${OUTCOME[mine.outcome]}. Waiting for ${otherName}.` : theirs ? `${cap(name(theirs.userId))} suggests: ${OUTCOME[theirs.outcome]}.` : ""}
              </Text>
            ) : null}
            {party && dispute ? (
              <View className="flex-row flex-wrap items-center gap-stack">
                {waitingMe && theirs ? (
                  <Button onPress={() => record("Settled between you", (x) => L.resolveDispute(x, o.id, me.id, theirs.outcome, Date.now()))}>Agree</Button>
                ) : null}
                {L.disputeOutcomes(o, dispute)
                  .filter((x) => x !== mine?.outcome && !(waitingMe && x === theirs?.outcome))
                  .map((x) => (
                    <Button
                      key={x}
                      variant="tinted"
                      accessibilityLabel={`Suggest: ${OUTCOME[x]}`}
                      onPress={() => record(theirs?.outcome === x ? "Settled between you" : `Suggested. It applies when ${otherName} agrees.`, (y) => L.resolveDispute(y, o.id, me.id, x, Date.now()))}
                    >
                      {cap(OUTCOME[x])}
                    </Button>
                  ))}
              </View>
            ) : null}
          </Panel>
        </View>
      ) : null}

      <SectionTitle>The terms</SectionTitle>
      <Term label="In return">{o.reward ?? "A favour, nothing in return"}</Term>
      <Line />
      <Term label="By">{o.deadline ? nearDay(o.deadline, today) : "No set day"}</Term>

      {changed && first ? (
        <>
          <SectionTitle>As first agreed</SectionTitle>
          {first.title !== o.title ? <Term label="Task">{first.title}</Term> : null}
          <Term label="In return">{first.reward ?? "A favour, nothing in return"}</Term>
          <Line />
          <Term label="By">{first.deadline ? nearDay(first.deadline, today) : "No set day"}</Term>
        </>
      ) : null}

      <SectionTitle>Who does what</SectionTitle>
      {taker ? (
        <Party user={taker} you={iAccepted} part={["do the task", "does the task"]} state={o.doneAt ? `Done ${dayMonth(o.doneAt)}` : "Still to do"} done={Boolean(o.doneAt)} />
      ) : (
        <View className="min-h-[64px] justify-center px-margin">
          <Text className="text-[17px] leading-[22px] text-muted-foreground">Nobody has accepted yet</Text>
        </View>
      )}
      <Line inset={20 + 40 + 12} />
      <Party
        user={from}
        you={iOffered}
        part={o.reward ? ["give the reward", "gives the reward"] : ["asked for the favour", "asked for the favour"]}
        state={!o.reward ? "Nothing owed in return" : o.receivedAt ? `Given, and received ${dayMonth(o.receivedAt)}` : o.deliveredAt ? `Given ${dayMonth(o.deliveredAt)}, not yet confirmed` : o.doneAt ? "Now due" : "Due once the task is done"}
        done={Boolean(o.reward && o.receivedAt)}
      />

      {actions ? <View className="gap-item px-margin pt-group">{actions}</View> : null}

      {shown.length > 1 ? (
        <>
          <SectionTitle>So far</SectionTitle>
          {shown.map(([label, at], i) => (
            <View key={`${label}-${at}`}>
              {i ? <Line /> : null}
              <View className="min-h-[44px] flex-row items-center px-margin">
                <Text className="flex-1 text-[15px] leading-[20px] text-foreground">{label}</Text>
                <Text className="text-[15px] leading-[20px] text-muted-foreground">{dayMonth(at)}</Text>
              </View>
            </View>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}
