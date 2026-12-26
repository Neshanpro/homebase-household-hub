import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/hb/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar, Icon, Lede, Line, NoHouse, SectionTitle, Status } from "@/components/hb/ui";
import { dayMonth, firstName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { scoped } from "@/lib/homebase/logic";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

export default function Versions() {
  const { s, me, household, hid } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const [openVersion, setOpenVersion] = useState<number | null>(null);

  if (!household) return <NoHouse />;

  const a = s.agreements.find((x) => x.householdId === hid);
  const name = (id: string) => (id === me.id ? "you" : firstName(s.users.find((u) => u.id === id)?.name ?? ""));
  const proposals = scoped(s.proposals, hid);
  const versions = a
    ? [{ version: a.version, clauses: a.clauses, adoptedAt: a.updatedAt, proposalId: a.proposalId, current: true }, ...[...a.history].reverse().map((h) => ({ ...h, current: false }))].filter((v) => v.clauses.length > 0)
    : [];
  const notAdopted = proposals.filter((p) => p.status === "rejected" || p.status === "withdrawn").sort((x, y) => (y.closedAt ?? 0) - (x.closedAt ?? 0));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}>
      <Lede detail="Every version is kept exactly as it was, with who approved it.">{versions.length === 0 ? "Nothing agreed yet" : `${versions.length} ${versions.length === 1 ? "version" : "versions"} so far`}</Lede>

      {versions.map((v, i) => {
        const from = proposals.find((p) => p.id === v.proposalId);
        const approvers = a?.signatures.filter((x) => x.version === v.version).map((x) => name(x.userId)) ?? [];
        const open = openVersion === v.version;
        return (
          <View key={v.version}>
            {i ? <Line /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={`Version ${v.version}. ${open ? "Hide" : "Show"} the wording`}
              onPress={() => setOpenVersion(open ? null : v.version)}
              className="min-h-[72px] flex-row items-center gap-item px-margin py-item active:bg-secondary"
            >
              <View className="flex-1 gap-inline">
                <View className="flex-row items-center gap-stack">
                  <Text className="font-display-semi text-[17px] leading-[22px] text-foreground">Version {v.version}</Text>
                  {v.current ? <Status tone="success">Current</Status> : null}
                </View>
                <Text className="text-[15px] leading-[20px] text-muted-foreground">
                  From {dayMonth(v.adoptedAt)}
                  {from ? `, after ${name(from.fromId) === "you" ? "your" : `${name(from.fromId)}'s`} proposal “${from.title}”` : ""}
                </Text>
                {approvers.length ? <Text className="text-[13px] leading-[18px] text-label">Approved by {approvers.join(", ")}</Text> : null}
              </View>
              <Icon name={open ? "chevron.up" : "chevron.down"} size={20} />
            </Pressable>
            {open ? (
              <View className="gap-item px-margin pb-inset">
                {v.clauses.map((cl, n) => (
                  <View key={cl.id} className="gap-inline">
                    <Text className="text-[15px] font-semibold leading-[20px] text-foreground">
                      {n + 1}. {cl.title}
                    </Text>
                    <Text className="text-[15px] leading-[22px] text-foreground">{cl.body}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}

      {notAdopted.length > 0 ? (
        <>
          <SectionTitle>Proposed, not adopted</SectionTitle>
          {notAdopted.map((p, i) => {
            const from = s.users.find((u) => u.id === p.fromId)!;
            return (
              <View key={p.id}>
                {i ? <Line inset={20 + 36 + 12} /> : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: "/proposal/[id]", params: { id: p.id } })}
                  className="min-h-[64px] flex-row items-center gap-item px-margin py-stack active:bg-secondary"
                >
                  <Avatar user={from} />
                  <View className="flex-1">
                    <Text className="text-[17px] leading-[22px] text-foreground">{p.title}</Text>
                    <Text className="text-[13px] leading-[18px] text-label">
                      {p.status === "withdrawn" ? "Withdrawn" : "Not approved"} {dayMonth(p.closedAt ?? p.createdAt)}
                    </Text>
                  </View>
                  <Icon name="chevron.right" size={20} />
                </Pressable>
              </View>
            );
          })}
        </>
      ) : null}
    </ScrollView>
  );
}
