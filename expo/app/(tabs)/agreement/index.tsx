import { router } from "expo-router";
import { FlatList, Pressable, Text, View } from "react-native";

import { Avatar, Eyebrow, Icon, NavRow, NoHouse, Panel, SectionTitle, Status, useTabBottom } from "@/components/hb/ui";
import { EmptyState, HeaderActions } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { success } from "@/lib/haptics";
import { dayMonth, firstName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { needsSignature, scoped, signAgreement } from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import { readable } from "@/lib/layout";
import { display, useThemeColors } from "@/lib/theme";

export default function AgreementScreen() {
  const { s, me, household, hid, members } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const toast = useToast();

  if (!household) return <NoHouse />;

  const agreement = s.agreements.find((a) => a.householdId === hid);
  const propose = (id?: string) => router.push({ pathname: "/add", params: id ? { kind: "clause", id } : { kind: "clause" } });
  const actions = [{ icon: "plus" as const, label: "Propose an addition", onPress: () => propose() }];
  const user = (id: string) => s.users.find((u) => u.id === id)!;
  const open = scoped(s.proposals, hid)
    .filter((p) => p.status === "open")
    .sort((a, b) => b.createdAt - a.createdAt);
  const closed = scoped(s.proposals, hid).filter((p) => p.status !== "open").length;
  const others = members.length - 1;

  const proposals =
    open.length > 0 ? (
      <View style={readable}>
        <SectionTitle className="mt-stack">Proposed</SectionTitle>
        <View className="gap-item px-margin">
          {open.map((p) => {
            const mine = p.fromId === me.id;
            const approved = p.votes.filter((v) => v.approve).length;
            const waitingOnMe = !mine && !p.votes.some((v) => v.userId === me.id);
            return (
              <Panel key={p.id} label={`Proposal: ${p.title}`} onPress={() => router.push({ pathname: "/proposal/[id]", params: { id: p.id } })} className="gap-stack">
                <View className="flex-row items-center gap-stack">
                  <Avatar user={user(p.fromId)} size={28} />
                  <Text className="flex-1 text-[13px] leading-[18px] text-label">
                    {mine ? "You propose" : `${firstName(user(p.fromId).name)} proposes`} {p.clauseId ? "a change" : "an addition"}
                  </Text>
                  {waitingOnMe ? <Status tone="coral">Your answer</Status> : null}
                </View>
                <Text className="font-display-semi text-[20px] leading-[26px] text-foreground">{p.title}</Text>
                <Text numberOfLines={2} className="text-[15px] leading-[21px] text-foreground">
                  {p.body}
                </Text>
                <Text className="text-[13px] leading-[18px] text-label">
                  {approved} of {others} approved
                </Text>
              </Panel>
            );
          })}
        </View>
      </View>
    ) : undefined;

  if (!agreement || agreement.clauses.length === 0) {
    return (
      <View className="flex-1 bg-background">
        <HeaderActions actions={actions} />
        {proposals ? <View className="pb-inset pt-stack">{proposals}</View> : null}
        <EmptyState
          systemImage="doc.text"
          title="No agreement yet"
          description="Anyone here can propose a point. It joins the agreement once everyone else approves it."
          action={{ label: "Propose the first point", onPress: () => propose() }}
        />
      </View>
    );
  }

  const signed = (userId: string) => !needsSignature(agreement, userId);
  const unsigned = members.filter((m) => !signed(m.user.id));
  const mine = agreement.signatures.find((x) => x.userId === me.id && x.version === agreement.version);

  const header = (
    <View>
      <View style={readable}>
        <View className="gap-stack px-margin pb-inset pt-stack">
          <Eyebrow>{`Version ${agreement.version}, agreed ${dayMonth(agreement.updatedAt)}`}</Eyebrow>
          <Text accessibilityRole="header" className="font-display-heavy text-[28px] leading-[34px] text-primary">
            {`The agreement of ${household.number} ${household.name}`}
          </Text>
          <Text className="text-[15px] leading-[21px] text-muted-foreground">What the people who live here have agreed between themselves. It is a shared understanding, not a legal contract.</Text>
          <View className="mt-stack h-[2px] w-[48px] bg-primary" />
        </View>
        <View className="flex-row items-center gap-item px-margin pb-stack">
          <View className="flex-row">
            {members.map(({ user: u }, i) => (
              <View key={u.id} style={{ marginLeft: i ? -8 : 0, opacity: signed(u.id) ? 1 : 0.35, borderRadius: 20, borderWidth: 2, borderColor: c.background }}>
                <Avatar user={u} size={32} />
              </View>
            ))}
          </View>
          <Text className="flex-1 text-[15px] leading-[20px] text-foreground">
            {unsigned.length === 0 ? "Approved by everyone" : `Waiting for ${unsigned.map((m) => (m.user.id === me.id ? "you" : firstName(m.user.name))).join(" and ")}`}
          </Text>
        </View>
        {needsSignature(agreement, me.id) ? (
          <View className="px-margin pb-stack pt-stack">
            <Button
              className="min-h-[52px]"
              onPress={() => {
                success();
                act((x) => signAgreement(x, hid, me.id, Date.now()));
                toast.show({ message: `You approved version ${agreement.version}` });
              }}
            >
              {`Approve version ${agreement.version}`}
            </Button>
          </View>
        ) : null}
      </View>
      {proposals}
      <View style={readable}>
        <SectionTitle>What we've agreed</SectionTitle>
      </View>
    </View>
  );

  const footer = (
    <View style={readable} className="pt-group">
      {mine ? (
        <View className="flex-row items-center gap-stack px-margin pb-inset">
          <Icon name="checkmark.circle.fill" size={20} color={c.success} />
          <Text className="flex-1 text-[15px] leading-[20px] text-foreground">You approved this version on {dayMonth(mine.at)}</Text>
        </View>
      ) : null}
      <NavRow icon="clock" label="Earlier versions and proposals" detail={String(agreement.history.length + closed)} onPress={() => router.push("/versions")} />
    </View>
  );

  return (
    <>
      <HeaderActions actions={actions} />
      <FlatList
        style={{ flex: 1, backgroundColor: c.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: bottom }}
        data={agreement.clauses}
        keyExtractor={(cl) => cl.id}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        ItemSeparatorComponent={() => <View className="h-[20px]" />}
        renderItem={({ item, index }) => (
          <View style={readable} className="flex-row gap-stack pl-margin pr-[8px]">
            <Text style={{ fontFamily: display.heavy, fontSize: 22, lineHeight: 28, width: 32, color: c.accent, fontVariant: ["tabular-nums"] }}>{index + 1}</Text>
            <View className="flex-1 gap-inline">
              <Text className="font-display text-[20px] leading-[28px] text-foreground">{item.title}</Text>
              <Text className="text-[17px] leading-[25px] text-foreground">{item.body}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Propose a change to ${item.title}`} onPress={() => propose(item.id)} className="h-[44px] w-[44px] items-center justify-center active:opacity-60">
              <Icon name="pencil" size={20} />
            </Pressable>
          </View>
        )}
      />
    </>
  );
}
