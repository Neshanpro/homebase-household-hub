import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { Text } from "@/components/hb/Text";

import { Icon, Lede, Line, NoHouse, Pair, Status, useTabBottom } from "@/components/hb/ui";
import { HeaderActions, SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { ago, firstName, nearDay, soft } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { offerState, scoped } from "@/lib/homebase/logic";
import { OFFER_STATE } from "@/lib/homebase/offerText";
import { getState } from "@/lib/homebase/store";
import type { Offer } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

type Bucket = "open" | "agreed" | "finished";

function bucketOf(o: Offer): Bucket {
  const st = offerState(o);
  return st === "open" ? "open" : st === "settled" ? "finished" : "agreed";
}

export default function Offers() {
  const { s, me, household, hid, now, today } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();
  // Opens on what you have agreed to when you are part of something there.
  const [view, setView] = useState<Bucket>(() => {
    const st = getState();
    const mine = st.offers.some((o) => o.householdId === st.activeHouseholdId && bucketOf(o) === "agreed" && (o.takenBy === st.meId || o.fromId === st.meId));
    return mine ? "agreed" : "open";
  });

  if (!household) return <NoHouse />;

  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const name = (id: string) => (id === me.id ? "You" : firstName(user(id).name));
  const mineFirst = (o: Offer) => Number(o.fromId === me.id || o.takenBy === me.id);
  const rows = scoped(s.offers, hid)
    .filter((o) => bucketOf(o) === view)
    .sort((a, b) => mineFirst(b) - mineFirst(a) || (b.receivedAt ?? b.doneAt ?? b.takenAt ?? b.createdAt) - (a.receivedAt ?? a.doneAt ?? a.takenAt ?? a.createdAt));

  const newOffer = () => router.push({ pathname: "/add", params: { kind: "offer" } });
  const lede = {
    open: { title: "Ask for a hand", detail: "Say what you need and, if you like, what you'll give in return." },
    agreed: { title: "Agreed between two people", detail: "One does the task, the other gives what was promised." },
    finished: { title: "Done and settled", detail: undefined },
  }[view];

  const header = (
    <View style={readable}>
      <View className="px-margin pb-stack pt-stack">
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
      <Lede detail={lede.detail}>{lede.title}</Lede>
    </View>
  );

  const empty = (
    <View style={readable} className="items-start gap-item px-margin">
      <Text className="text-[15px] leading-[21px] text-muted-foreground">
        {view === "open" ? "Nobody is asking for anything right now." : view === "agreed" ? "Offers someone has accepted stay here until the task is done and any reward has been given and received." : "Offers that have been carried out will show here."}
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
            <Line inset={20 + 62 + 12} />
          </View>
        )}
        renderItem={({ item: o }) => {
          const st = offerState(o);
          const from = user(o.fromId);
          const who = st === "open" ? `${name(o.fromId)} asked, ${soft(ago(o.createdAt, now))}` : `${name(o.fromId)} and ${name(o.takenBy ?? "").replace("You", "you")}`;
          return (
            <Pressable
              style={readable}
              accessibilityRole="button"
              accessibilityLabel={`${o.title}. ${OFFER_STATE[st].label}. ${who}`}
              onPress={() => router.push({ pathname: "/offer/[id]", params: { id: o.id } })}
              className="min-h-[88px] flex-row items-center gap-item px-margin py-item active:bg-secondary"
            >
              <View className="w-[62px]">
                <Pair a={from} b={o.takenBy ? user(o.takenBy) : undefined} ground={c.background} />
              </View>
              <View className="flex-1 gap-inline">
                <Text className="font-display-semi text-[17px] leading-[22px] text-foreground">{o.title}</Text>
                <Text className="text-[15px] leading-[20px] text-muted-foreground">{o.reward ? `In return: ${o.reward}` : "A favour, nothing in return"}</Text>
                <Text className="text-[13px] leading-[18px] text-label">
                  {who}
                  {o.deadline && st !== "settled" ? `, by ${soft(nearDay(o.deadline, today))}` : ""}
                </Text>
                {st === "open" || st === "settled" ? null : <Status tone={OFFER_STATE[st].tone}>{OFFER_STATE[st].label}</Status>}
              </View>
              <Icon name="chevron.right" size={20} />
            </Pressable>
          );
        }}
      />
    </>
  );
}
