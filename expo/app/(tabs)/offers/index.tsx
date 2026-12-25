import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Text, View } from "react-native";

import { Avatar, Icon, Line, NoHouse, Points, useTabBottom } from "@/components/hb/ui";
import { HeaderActions, SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { useToast } from "@/components/ui/Toast";
import { success, tick } from "@/lib/haptics";
import { ago, dayMonth, firstName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { available, completeOffer, pledged, redeem, releaseOffer, scoped, takeOffer, withdrawOffer } from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import type { Offer, Redemption, Reward } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { display, useThemeColors } from "@/lib/theme";

type Row = { key: string; offer?: Offer; reward?: Reward; redemption?: Redemption };

export default function Offers() {
  const { s, me, household, hid, now } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const toast = useToast();
  const [view, setView] = useState<"offers" | "rewards">("offers");

  if (!household) return <NoHouse />;

  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const name = (id: string) => (id === me.id ? "You" : firstName(user(id).name));
  const spend = available(s, hid, me.id);
  const promised = pledged(s, hid, me.id);

  const rank = (o: Offer) => (o.doneAt ? 4 : o.takenBy === me.id ? 0 : !o.takenBy && o.fromId !== me.id ? 1 : o.fromId === me.id ? 2 : 3);
  const offers = scoped(s.offers, hid).sort((a, b) => rank(a) - rank(b) || (b.doneAt ?? b.createdAt) - (a.doneAt ?? a.createdAt));
  const rewards = scoped(s.rewards, hid).sort((a, b) => a.cost - b.cost);
  const redemptions = scoped(s.redemptions, hid).sort((a, b) => b.at - a.at);

  const rows: Row[] =
    view === "offers"
      ? offers.map((o) => ({ key: o.id, offer: o }))
      : [...rewards.map((r) => ({ key: r.id, reward: r })), ...redemptions.map((x) => ({ key: x.id, redemption: x }))];

  const newOffer = () => router.push({ pathname: "/add", params: { kind: "offer" } });

  const header = (
    <View style={readable} className="px-margin pb-inset pt-stack">
      <RollingNumber value={spend} size={56} weight="heavy" fontFamily={display.heavy} unit="points to spend" color={c.clay} />
      {promised > 0 ? <Text className="text-[13px] leading-[18px] text-muted-foreground">{promised} more promised in your open offers</Text> : null}
      <View className="mt-inset">
        <SegmentedControl
          options={[
            { label: "Offers", value: "offers" },
            { label: "Rewards", value: "rewards" },
          ]}
          value={view}
          onChange={setView}
        />
      </View>
    </View>
  );

  const empty = (
    <View style={readable} className="items-center gap-item px-margin py-group">
      <Text className="text-center text-[15px] leading-[20px] text-muted-foreground">
        {view === "offers"
          ? "Can't do your turn? Put it up for points and someone in the house can take it."
          : "Rewards the house agrees on will show here, with what they cost."}
      </Text>
      {view === "offers" ? <Button onPress={newOffer}>Make an offer</Button> : null}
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
        keyExtractor={(r) => r.key}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={() => <View style={readable}><Line inset={20 + 36 + 12} /></View>}
        renderItem={({ item }) => {
          if (item.offer) {
            const o = item.offer;
            const mineToDo = o.takenBy === me.id && !o.doneAt;
            const canTake = !o.takenBy && o.fromId !== me.id;
            const myOpen = o.fromId === me.id && !o.takenBy;
            const status = o.doneAt
              ? `${name(o.takenBy!)} did it · ${dayMonth(o.doneAt)}`
              : o.takenBy
                ? o.takenBy === me.id
                  ? `For ${firstName(user(o.fromId).name)} · yours to do`
                  : `${name(o.takenBy)} ${o.takenBy === me.id ? "are" : "is"} on it`
                : `${name(o.fromId)} · ${ago(o.createdAt, now)}`;
            return (
              <View style={readable} className="flex-row gap-item px-margin py-item">
                <Avatar user={user(o.fromId)} />
                <View className="flex-1 gap-inline">
                  <Text className={o.doneAt ? "text-[17px] leading-[22px] text-muted-foreground" : "text-[17px] leading-[22px] text-foreground"}>{o.title}</Text>
                  <Text className="text-[13px] leading-[18px] text-muted-foreground">{status}</Text>
                  {mineToDo || canTake || myOpen ? (
                    <View className="mt-stack flex-row gap-stack">
                      {canTake ? (
                        <Button
                          variant="tinted"
                          onPress={() => {
                            tick();
                            const { undo } = act((x) => takeOffer(x, o.id, me.id));
                            toast.show({ message: "It's yours to do", action: { label: "Undo", onPress: undo } });
                          }}
                        >
                          I'll take it
                        </Button>
                      ) : null}
                      {mineToDo ? (
                        <>
                          <Button
                            onPress={() => {
                              success();
                              const { undo } = act((x) => completeOffer(x, o.id, me.id, Date.now()));
                              toast.show({ message: `Done. ${o.points} points from ${firstName(user(o.fromId).name)}`, action: { label: "Undo", onPress: undo } });
                            }}
                          >
                            Mark done
                          </Button>
                          <Button variant="ghost" onPress={() => act((x) => releaseOffer(x, o.id, me.id))}>
                            Hand back
                          </Button>
                        </>
                      ) : null}
                      {myOpen ? (
                        <Button
                          variant="ghost"
                          onPress={() => {
                            const { undo } = act((x) => withdrawOffer(x, o.id, me.id));
                            toast.show({ message: "Offer withdrawn", action: { label: "Undo", onPress: undo } });
                          }}
                        >
                          Withdraw
                        </Button>
                      ) : null}
                    </View>
                  ) : null}
                </View>
                <Points value={o.points} sign={!o.doneAt || o.takenBy === me.id ? o.fromId !== me.id : false} />
              </View>
            );
          }
          if (item.reward) {
            const r = item.reward;
            const short = r.cost - spend;
            return (
              <View style={readable} className="min-h-[64px] flex-row items-center gap-item px-margin py-stack">
                <View className="h-[36px] w-[36px] items-center justify-center rounded-full bg-secondary">
                  <Icon name={r.symbol} size={20} color={c.primary} />
                </View>
                <View className="flex-1">
                  <Text className="text-[17px] leading-[22px] text-foreground">{r.title}</Text>
                  {short > 0 ? <Text className="text-[13px] leading-[18px] text-muted-foreground">{short} more to go</Text> : null}
                </View>
                {short > 0 ? (
                  <Points value={r.cost} sign={false} />
                ) : (
                  <Button
                    accessibilityLabel={`Redeem ${r.title} for ${r.cost} points`}
                    onPress={() => {
                      success();
                      const { undo } = act((x) => redeem(x, r.id, me.id, Date.now()));
                      toast.show({ message: `${r.title} is yours`, action: { label: "Undo", onPress: undo } });
                    }}
                  >
                    {`Redeem ${r.cost}`}
                  </Button>
                )}
              </View>
            );
          }
          const x = item.redemption!;
          const reward = s.rewards.find((r) => r.id === x.rewardId);
          return (
            <View style={readable} className="min-h-[56px] flex-row items-center gap-item px-margin py-stack">
              <Avatar user={user(x.userId)} />
              <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">
                {name(x.userId)} redeemed “{reward?.title ?? "a reward"}” · {dayMonth(x.at)}
              </Text>
            </View>
          );
        }}
      />
    </>
  );
}
