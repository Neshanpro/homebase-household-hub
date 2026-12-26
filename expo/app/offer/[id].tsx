import { router, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { Text } from "@/components/hb/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Answer, Avatar, Line, Note, Panel, SectionTitle, Status, Steps, Timeline } from "@/components/hb/ui";
import { EmptyState } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { success, tick } from "@/lib/haptics";
import { firstName, nearDay, shortDate, soft } from "@/lib/homebase/format";
import { offerHistory, OUTCOME } from "@/lib/homebase/history";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import { OFFER_STATE } from "@/lib/homebase/offerText";
import { act } from "@/lib/homebase/store";
import type { State, User } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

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
function Party({ user, you, part, what }: { user: User; you: boolean; part: [you: string, they: string]; what?: string }) {
  return (
    <View className="min-h-[60px] flex-row items-center gap-item py-stack">
      <Avatar user={user} size={40} />
      <View className="flex-1">
        <Text className="text-[17px] leading-[22px] text-foreground">
          <Text className="font-semibold">{you ? "You" : firstName(user.name)}</Text> {you ? part[0] : part[1]}
        </Text>
        {what ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{what}</Text> : null}
      </View>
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
  const shown = offerHistory(o, (uid) => cap(name(uid)));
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
      <View className="px-inset pt-stack">
        <Panel className="gap-inset">
          <View className="gap-stack">
            <Text accessibilityRole="header" className="font-display-heavy text-[28px] leading-[34px] text-primary">
              {o.title}
            </Text>
            {st === "open" ? null : <Status tone={OFFER_STATE[st].tone}>{OFFER_STATE[st].label}</Status>}
            {o.description ? <Text className="text-[17px] leading-[24px] text-foreground">{o.description}</Text> : null}
          </View>
          <View>
            {taker ? (
              <Party user={taker} you={iAccepted} part={["do the task", "does the task"]} what={o.deadline ? `By ${soft(nearDay(o.deadline, today))}` : "No set day"} />
            ) : (
              <View className="min-h-[60px] justify-center py-stack">
                <Text className="text-[17px] leading-[22px] text-muted-foreground">Nobody has accepted yet{o.deadline ? `. Needed by ${soft(nearDay(o.deadline, today))}.` : ""}</Text>
              </View>
            )}
            <Line inset={taker ? 40 + 12 : 0} />
            <Party user={from} you={iOffered} part={o.reward ? ["give in return", "gives in return"] : ["asked for the favour", "asked for the favour"]} what={o.reward ?? "Nothing in return"} />
          </View>
          {taker ? (
            <Steps
              steps={[
                { label: "Accepted", detail: o.takenAt ? shortDate(o.takenAt) : undefined, done: true },
                { label: "Task done", detail: o.doneAt ? shortDate(o.doneAt) : undefined, done: Boolean(o.doneAt) },
                ...(o.reward
                  ? [
                      { label: "Reward given", detail: o.deliveredAt ? shortDate(o.deliveredAt) : undefined, done: Boolean(o.deliveredAt) },
                      { label: "Received", detail: o.receivedAt ? shortDate(o.receivedAt) : undefined, done: Boolean(o.receivedAt) },
                    ]
                  : []),
              ]}
            />
          ) : null}
        </Panel>
      </View>

      {r && st === "renegotiating" ? (
        <View className="px-margin pt-group">
          <View className="gap-item">
            <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-foreground">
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
          </View>
        </View>
      ) : null}

      {st === "disputed" ? (
        <View className="px-margin pt-group">
          <View className="gap-item">
            <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-foreground">{party ? "You two don't agree on this yet" : `${firstName(from.name)} and ${taker ? firstName(taker.name) : ""} don't agree on this yet`}</Text>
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
          </View>
        </View>
      ) : null}

      {changed && first ? (
        <>
          <SectionTitle>As first agreed</SectionTitle>
          {first.title !== o.title ? <Term label="Task">{first.title}</Term> : null}
          <Term label="In return">{first.reward ?? "A favour, nothing in return"}</Term>
          <Line />
          <Term label="By">{first.deadline ? nearDay(first.deadline, today) : "No set day"}</Term>
        </>
      ) : null}

      {actions ? <View className="gap-item px-margin pt-group">{actions}</View> : null}

      <SectionTitle>So far</SectionTitle>
      <Note>Oldest first. Nothing here can be edited.</Note>
      <Timeline entries={shown} />
    </ScrollView>
  );
}
