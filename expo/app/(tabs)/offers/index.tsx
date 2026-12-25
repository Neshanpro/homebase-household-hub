import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Text, View } from "react-native";

import { Avatar, Icon, Line, NoHouse, useTabBottom } from "@/components/hb/ui";
import { HeaderActions, SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { success, tick } from "@/lib/haptics";
import { ago, dayMonth, firstName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { completeOffer, confirmDelivered, confirmReceived, offerState, releaseOffer, scoped, takeOffer, withdrawOffer } from "@/lib/homebase/logic";
import { act, getState } from "@/lib/homebase/store";
import type { Offer } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

type Bucket = "open" | "agreed" | "finished";

/** Which list an offer sits in for this person. One waiting for their "got it" stays with the agreed ones. */
function bucketOf(o: Offer, meId: string): Bucket {
  const st = offerState(o);
  if (st === "open") return "open";
  if (st === "agreed" || st === "rewardDue") return "agreed";
  return o.reward && !o.receivedAt && o.takenBy === meId ? "agreed" : "finished";
}

export default function Offers() {
  const { s, me, household, hid, now } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const toast = useToast();
  // Opens on what you have agreed to when something there is waiting on you.
  const [view, setView] = useState<Bucket>(() => {
    const st = getState();
    const mine = st.offers.some(
      (o) => o.householdId === st.activeHouseholdId && bucketOf(o, st.meId) === "agreed" && (o.takenBy === st.meId || o.fromId === st.meId),
    );
    return mine ? "agreed" : "open";
  });

  if (!household) return <NoHouse />;

  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const first = (id: string) => firstName(user(id).name);
  const name = (id: string) => (id === me.id ? "You" : first(id));

  const rows = scoped(s.offers, hid)
    .filter((o) => bucketOf(o, me.id) === view)
    .sort((a, b) => (b.deliveredAt ?? b.doneAt ?? b.createdAt) - (a.deliveredAt ?? a.doneAt ?? a.createdAt));

  const newOffer = () => router.push({ pathname: "/add", params: { kind: "offer" } });

  const header = (
    <View style={readable} className="px-margin pb-stack pt-stack">
      <SegmentedControl
        options={[
          { label: "Open", value: "open" },
          { label: "Agreed", value: "agreed" },
          { label: "Finished", value: "finished" },
        ]}
        value={view}
        onChange={setView}
      />
    </View>
  );

  const empty = (
    <View style={readable} className="items-center gap-item px-margin py-group">
      <Text className="text-center text-[15px] leading-[20px] text-muted-foreground">
        {view === "open"
          ? "Need a hand with something? Ask for it here, and say what you'll give in return if you like."
          : view === "agreed"
            ? "Offers someone has accepted show here until the task is done and any reward has been given."
            : "Offers that have been carried out will show here."}
      </Text>
      {view === "open" ? <Button onPress={newOffer}>Make an offer</Button> : null}
    </View>
  );

  return (
    <>
      <HeaderActions actions={[{ icon: "plus", label: "New offer", onPress: newOffer }]} />
      <FlatList
        style={{ flex: 1, backgroundColor: c.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: bottom }}
        data={rows}
        keyExtractor={(o) => o.id}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={() => (
          <View style={readable}>
            <Line inset={20 + 36 + 12} />
          </View>
        )}
        renderItem={({ item: o }) => {
          const st = offerState(o);
          const iOffered = o.fromId === me.id;
          const iAccepted = o.takenBy === me.id;
          const taker = o.takenBy;

          let status: string;
          if (st === "open") status = `${name(o.fromId)} asked · ${ago(o.createdAt, now)}`;
          else if (st === "agreed")
            status = iAccepted
              ? `You agreed to do this for ${first(o.fromId)}`
              : iOffered
                ? `${first(taker!)} agreed to do this for you`
                : `${first(taker!)} agreed to do this for ${first(o.fromId)}`;
          else if (st === "rewardDue")
            status = iOffered
              ? `${first(taker!)} did it. The reward is yours to give.`
              : iAccepted
                ? `You did it. Waiting for ${first(o.fromId)} to give the reward.`
                : `${first(taker!)} did it. Reward still to come from ${first(o.fromId)}.`;
          else if (!o.reward) status = `${name(taker!)} did it · ${dayMonth(o.doneAt ?? o.createdAt)}`;
          else if (o.receivedAt) status = `${name(taker!)} did it · reward given and received`;
          else status = iAccepted ? `${first(o.fromId)} says the reward was given · ${dayMonth(o.deliveredAt ?? 0)}` : `${name(taker!)} did it · reward given ${dayMonth(o.deliveredAt ?? 0)}`;

          return (
            <View style={readable} className="flex-row gap-item px-margin py-item">
              <Avatar user={user(o.fromId)} />
              <View className="flex-1 gap-inline">
                <Text className="text-[17px] leading-[22px] text-foreground">{o.title}</Text>
                <View className="flex-row gap-stack py-inline">
                  <Icon name="gift" size={20} color={o.reward ? c.clay : c.mutedForeground} />
                  <Text className={cn("flex-1 text-[15px] leading-[20px]", o.reward ? "font-semibold text-foreground" : "text-muted-foreground")}>
                    {o.reward ? `In return: ${o.reward}` : "A favour, nothing in return"}
                  </Text>
                </View>
                <Text className="text-[13px] leading-[18px] text-muted-foreground">{status}</Text>

                <View className="flex-row flex-wrap gap-stack">
                  {st === "open" && !iOffered ? (
                    <Button
                      className="mt-stack"
                      accessibilityLabel={`Accept: ${o.title}`}
                      onPress={() => {
                        tick();
                        const { undo } = act((x) => takeOffer(x, o.id, me.id));
                        toast.show({
                          message: o.reward ? `Agreed. You do the task, ${first(o.fromId)} gives the reward.` : "Agreed. It's yours to do.",
                          action: { label: "Undo", onPress: undo },
                        });
                      }}
                    >
                      Accept
                    </Button>
                  ) : null}
                  {st === "open" && iOffered ? (
                    <Button
                      variant="ghost"
                      className="mt-stack"
                      onPress={() => {
                        const { undo } = act((x) => withdrawOffer(x, o.id, me.id));
                        toast.show({ message: "Offer withdrawn", action: { label: "Undo", onPress: undo } });
                      }}
                    >
                      Withdraw
                    </Button>
                  ) : null}
                  {st === "agreed" && iAccepted ? (
                    <>
                      <Button
                        className="mt-stack"
                        onPress={() => {
                          success();
                          const { undo } = act((x) => completeOffer(x, o.id, me.id, Date.now()));
                          toast.show({ message: o.reward ? `Done. Over to ${first(o.fromId)} for the reward.` : "Done. Thank you.", action: { label: "Undo", onPress: undo } });
                        }}
                      >
                        Mark done
                      </Button>
                      <Button
                        variant="ghost"
                        className="mt-stack"
                        onPress={() => {
                          const { undo } = act((x) => releaseOffer(x, o.id, me.id));
                          toast.show({ message: "Handed back. It's open again.", action: { label: "Undo", onPress: undo } });
                        }}
                      >
                        Hand back
                      </Button>
                    </>
                  ) : null}
                  {st === "rewardDue" && iOffered ? (
                    <Button
                      className="mt-stack"
                      onPress={() => {
                        success();
                        const { undo } = act((x) => confirmDelivered(x, o.id, me.id, Date.now()));
                        toast.show({ message: `Marked as given to ${first(taker!)}`, action: { label: "Undo", onPress: undo } });
                      }}
                    >
                      I've given the reward
                    </Button>
                  ) : null}
                  {st === "settled" && o.reward && !o.receivedAt && iAccepted ? (
                    <Button
                      variant="tinted"
                      className="mt-stack"
                      onPress={() => {
                        success();
                        const { undo } = act((x) => confirmReceived(x, o.id, me.id, Date.now()));
                        toast.show({ message: "Confirmed. All settled.", action: { label: "Undo", onPress: undo } });
                      }}
                    >
                      I got it
                    </Button>
                  ) : null}
                </View>
              </View>
            </View>
          );
        }}
      />
    </>
  );
}
