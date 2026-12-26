import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, View } from "react-native";

import { openAdd } from "@/components/hb/actions";
import { Text } from "@/components/hb/Text";
import { Avatar, Icon, NoHouse, PillTabs, ScreenHeader, Status, Tile, useChange, useTabBottom } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { success, tick } from "@/lib/haptics";
import { dayHeading, firstName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import { OFFER_STATE } from "@/lib/homebase/offerText";
import { offerPhoto } from "@/lib/homebase/pictures";
import { act } from "@/lib/homebase/store";
import type { Offer } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

export default function Offers() {
  const { s, me, household, hid, today } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const toast = useToast();
  const { change } = useChange();
  // The list chosen by hand belongs to the household it was chosen in; any other household opens on its own default.
  const [picked, setPicked] = useState<{ hid: string; view: L.OfferBucket } | null>(null);
  // The offer whose terms are being confirmed, and those accepted on this visit (they stay in view, marked accepted).
  const [confirming, setConfirming] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<string[]>([]);

  if (!household) return <NoHouse />;

  const view = picked?.hid === hid ? picked.view : L.defaultOfferBucket(s, hid, me.id);
  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const name = (id: string) => (id === me.id ? "You" : firstName(user(id).name));
  const all = L.scoped(s.offers, hid);
  const open = L.openOffersFor(s, hid, me.id);
  const hidden = all.filter((o) => L.offerBucket(o) === "open" && L.offerMarked(s, o.id, me.id, "hidden")).length;
  const saved = (o: Offer) => L.offerMarked(s, o.id, me.id, "saved");
  const mineFirst = (o: Offer) => Number(o.fromId === me.id || o.takenBy === me.id);
  const latest = (o: Offer) => o.receivedAt ?? o.closedAt ?? o.doneAt ?? o.takenAt ?? o.createdAt;
  const rows =
    view === "open"
      ? [...open, ...all.filter((o) => accepted.includes(o.id) && L.offerBucket(o) !== "open")].sort((a, b) => Number(saved(b)) - Number(saved(a)) || b.createdAt - a.createdAt)
      : all.filter((o) => L.offerBucket(o) === view).sort((a, b) => Number(saved(b)) - Number(saved(a)) || mineFirst(b) - mineFirst(a) || latest(b) - latest(a));
  const count = (b: L.OfferBucket) => (b === "open" ? open.length : all.filter((o) => L.offerBucket(o) === b).length);
  const newOffer = () => openAdd("offer");
  const openOffer = (id: string) => router.push({ pathname: "/offer/[id]", params: { id } });

  const empty = (
    <View style={readable} className="items-start gap-item px-margin pt-stack">
      <Text className="text-[15px] leading-[21px] text-muted-foreground">
        {view === "open"
          ? "Nobody is asking for anything right now. Say what you need a hand with and, if you like, what you'll give in return."
          : view === "active"
            ? "Offers someone has accepted stay here until the task is done and any reward has been given and received."
            : "Offers that have been carried out will show here."}
      </Text>
      {view === "open" ? <Button onPress={newOffer}>New offer</Button> : null}
    </View>
  );

  const card = (o: Offer) => {
    const st = L.offerState(o);
    const from = user(o.fromId);
    const taker = o.takenBy ? user(o.takenBy) : undefined;
    const mine = o.fromId === me.id;
    const justAccepted = accepted.includes(o.id) && o.takenBy === me.id;
    const isSaved = saved(o);
    const compact = view === "done";
    return (
      <Tile className="overflow-hidden">
        {compact ? null : (
          <View>
            <Pressable accessibilityRole="button" accessibilityLabel={`${o.title}. Open the offer`} onPress={() => openOffer(o.id)} className="active:opacity-90">
              <Image source={offerPhoto(o)} contentFit="cover" accessible={false} style={{ width: "100%", height: 132 }} />
            </Pressable>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSaved }}
              aria-checked={isSaved}
              accessibilityLabel={`Save ${o.title}`}
              onPress={() => {
                tick();
                act((x) => L.toggleOfferSaved(x, o.id, me.id));
                toast.show({ message: isSaved ? "No longer saved" : "Saved. It stays at the top of your list." });
              }}
              className="absolute right-[4px] top-[4px] h-[44px] w-[44px] items-center justify-center active:opacity-70"
            >
              <View className="h-[34px] w-[34px] items-center justify-center rounded-control bg-card">
                <Icon name={isSaved ? "bookmark.fill" : "bookmark"} size={20} color={c.primary} />
              </View>
            </Pressable>
          </View>
        )}
        <View className="gap-item p-inset">
          <Pressable accessibilityRole="button" accessibilityLabel={`${o.title}. Open the offer`} onPress={() => openOffer(o.id)} className="gap-inline active:opacity-60">
            <View className="flex-row items-start gap-stack">
              <Text className="flex-1 font-display text-[22px] leading-[28px] text-foreground">{o.title}</Text>
              {compact ? <Icon name="chevron.right" size={20} /> : null}
            </View>
            {o.description ? <Text className="text-[15px] leading-[21px] text-muted-foreground">{o.description}</Text> : null}
            {st === "open" ? null : <Status tone={OFFER_STATE[st].tone}>{OFFER_STATE[st].label}</Status>}
          </Pressable>

          <View className="flex-row items-center gap-item">
            <Icon name="gift" size={22} color={c.foreground} />
            <View className="flex-1">
              <Text className="text-[13px] leading-[18px] text-label">In return</Text>
              <Text className="text-[15px] leading-[20px] text-foreground">{o.reward ?? "A favour, nothing in return"}</Text>
            </View>
          </View>

          {/* Who does the task, and for whom. */}
          <View className="flex-row items-center gap-stack">
            {taker || !mine ? <Avatar user={taker ?? me} size={32} /> : <View className="h-[32px] w-[32px] items-center justify-center rounded-full bg-secondary"><Icon name="person" size={18} /></View>}
            <Text className="text-[15px] font-semibold leading-[20px] text-foreground">{taker ? name(taker.id) : mine ? "Anyone" : "You"}</Text>
            <Icon name="arrow.right" size={18} color={c.foreground} />
            <Avatar user={from} size={32} />
            <Text className="flex-1 text-[15px] font-semibold leading-[20px] text-foreground">{name(from.id)}</Text>
          </View>

          {o.deadline && !compact ? (
            <View className="flex-row items-center gap-item">
              <Icon name="calendar" size={22} color={c.foreground} />
              <Text className="flex-1 text-[15px] leading-[20px] text-foreground">By {dayHeading(o.deadline)}{o.deadline === today ? " (today)" : ""}</Text>
            </View>
          ) : null}

          {justAccepted ? (
            <View accessibilityRole="text" accessibilityLabel="Accepted" className="min-h-[48px] flex-row items-center justify-center gap-stack rounded-control bg-success/[0.14]">
              <Text className="text-[17px] font-bold leading-[22px] text-success">Accepted</Text>
              <Icon name="checkmark" size={20} color={c.success} />
            </View>
          ) : st === "open" && !mine && confirming === o.id ? (
            <View className="gap-item">
              <Text className="text-[15px] leading-[21px] text-foreground">
                By accepting, you agree to do this{o.deadline ? ` by ${dayHeading(o.deadline)}` : ""}. {o.reward ? `${firstName(from.name)} agrees to give you: ${o.reward}.` : `${firstName(from.name)} is asking a favour, with nothing in return.`} After that, the terms change only if you both agree.
              </Text>
              <View className="flex-row gap-stack">
                <Button
                  className="min-h-[48px] flex-1"
                  accessibilityLabel={`Accept these terms: ${o.title}`}
                  onPress={() => {
                    success();
                    if (act((x) => L.takeOffer(x, o.id, me.id, Date.now())).changed) {
                      setAccepted((list) => [...list, o.id]);
                      toast.show({ message: o.reward ? `Agreed. You do the task, ${firstName(from.name)} gives the reward.` : "Agreed. It's yours to do." });
                    }
                    setConfirming(null);
                  }}
                >
                  Accept these terms
                </Button>
                <Button variant="quiet" className="min-h-[48px]" accessibilityLabel={`Go back: ${o.title}`} onPress={() => setConfirming(null)}>
                  Back
                </Button>
              </View>
            </View>
          ) : st === "open" && !mine ? (
            <View className="flex-row gap-stack">
              <Button
                className="min-h-[48px] flex-1"
                accessibilityLabel={`Accept: ${o.title}`}
                onPress={() => {
                  tick();
                  setConfirming(o.id);
                }}
              >
                Accept
              </Button>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Not now: ${o.title}`}
                onPress={() => change("Put aside. Only you no longer see it.", (x) => L.setOfferHidden(x, o.id, me.id, true))}
                className="min-h-[48px] flex-1 items-center justify-center rounded-control border border-foreground/20 bg-card active:bg-secondary"
              >
                <Text className="text-[15px] font-semibold leading-[20px] text-foreground">Not now</Text>
              </Pressable>
            </View>
          ) : st === "open" ? (
            <Button variant="quiet" accessibilityLabel={`Withdraw: ${o.title}`} onPress={() => change("Offer withdrawn", (x) => L.withdrawOffer(x, o.id, me.id))}>
              Withdraw this offer
            </Button>
          ) : compact ? null : (
            <Button variant="tinted" accessibilityLabel={`Open: ${o.title}`} onPress={() => openOffer(o.id)}>
              See where it stands
            </Button>
          )}
        </View>
      </Tile>
    );
  };

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title="Offers"
        actions={[
          { label: "New offer", onPress: newOffer },
          ...(hidden ? [{ label: `Show offers I put aside (${hidden})`, onPress: () => change("They're back in your list", (x) => L.showHiddenOffers(x, hid, me.id)) }] : []),
        ]}
      />
      <PillTabs<L.OfferBucket>
        value={view}
        onChange={(v) => {
          setPicked({ hid, view: v });
          setConfirming(null);
          setAccepted([]);
        }}
        options={[
          { label: "Open", value: "open", count: count("open") },
          { label: "Active", value: "active", count: count("active") },
          { label: "Done", value: "done" },
        ]}
      />
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 16, paddingBottom: bottom }}
        data={rows}
        keyExtractor={(o) => o.id}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        renderItem={({ item }) => card(item)}
      />
    </View>
  );
}
