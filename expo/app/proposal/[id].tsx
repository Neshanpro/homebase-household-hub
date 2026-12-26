import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { Text } from "@/components/hb/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar, Line, SectionTitle, Status, type Tone } from "@/components/hb/ui";
import { EmptyState } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { success, tick } from "@/lib/haptics";
import { dayMonth, firstName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { voteProposal, withdrawProposal } from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

const OUTCOME: Record<string, { label: string; tone: Tone }> = {
  open: { label: "Open for answers", tone: "accent" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Not approved", tone: "neutral" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
};

export default function ProposalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, me, household, hid, members } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();

  const p = s.proposals.find((x) => x.id === id && x.householdId === hid);
  if (!p || !household) {
    return (
      <View className="flex-1 bg-background">
        <EmptyState systemImage="doc.text" title="This proposal isn't here" description="It belongs to another household." action={{ label: "Go back", onPress: () => router.back() }} />
      </View>
    );
  }

  const from = s.users.find((u) => u.id === p.fromId)!;
  const mine = p.fromId === me.id;
  const agreement = s.agreements.find((a) => a.householdId === hid);
  // What the clause said when this was proposed: the current wording while open, the replaced version once adopted.
  const before = p.clauseId
    ? (p.status === "approved" ? agreement?.history.find((h) => h.version === (p.resultVersion ?? 0) - 1)?.clauses : agreement?.clauses)?.find((cl) => cl.id === p.clauseId)
    : undefined;
  const myVote = p.votes.find((v) => v.userId === me.id);
  const open = p.status === "open";
  // Everyone asked: those who answered, and (while open) those who still live here and have not.
  const asked = [
    ...p.votes.map((v) => ({ user: s.users.find((u) => u.id === v.userId)!, vote: v as (typeof p.votes)[number] | undefined })),
    ...(open ? members.filter((m) => m.user.id !== p.fromId && !p.votes.some((v) => v.userId === m.user.id)).map((m) => ({ user: m.user, vote: undefined })) : []),
  ];

  const answer = (approve: boolean) => {
    if (approve) success();
    else tick();
    // A vote is an answer given to the house: once submitted it stands, so the toast offers no Undo.
    if (act((x) => voteProposal(x, p.id, me.id, approve, Date.now())).changed) toast.show({ message: approve ? "You approved it. Your answer is recorded." : "You didn't approve it. The proposal is closed." });
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}>
      <View className="gap-item px-margin pt-inset">
        <View className="flex-row items-center gap-stack">
          <Avatar user={from} size={28} />
          <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">
            {mine ? "You" : firstName(from.name)} proposed {p.clauseId ? "a change" : "an addition"} on {dayMonth(p.createdAt)}
          </Text>
        </View>
        <Text accessibilityRole="header" className="font-display-heavy text-[28px] leading-[34px] text-primary">
          {p.title}
        </Text>
        <Status tone={OUTCOME[p.status].tone}>{p.status === "approved" ? `Approved, became version ${p.resultVersion}` : OUTCOME[p.status].label}</Status>
        <Text className="text-[17px] leading-[25px] text-foreground">{p.body}</Text>
      </View>

      {before && (before.body !== p.body || before.title !== p.title) ? (
        <>
          <SectionTitle>{open ? "What it says now" : "What it said before"}</SectionTitle>
          <View className="gap-inline px-margin">
            {before.title !== p.title ? <Text className="text-[17px] font-semibold leading-[22px] text-muted-foreground">{before.title}</Text> : null}
            <Text className="text-[17px] leading-[25px] text-muted-foreground">{before.body}</Text>
          </View>
        </>
      ) : null}

      <SectionTitle>Answers</SectionTitle>
      {asked.length === 0 ? <Text className="px-margin text-[15px] leading-[21px] text-muted-foreground">Nobody else needed to answer.</Text> : null}
      {asked.map(({ user, vote }, i) => (
        <View key={user.id}>
          {i ? <Line inset={20 + 36 + 12} /> : null}
          <View className="min-h-[56px] flex-row items-center gap-item px-margin">
            <Avatar user={user} />
            <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{user.id === me.id ? "You" : firstName(user.name)}</Text>
            {vote ? <Status tone={vote.approve ? "success" : "neutral"}>{vote.approve ? `Approved ${dayMonth(vote.at)}` : `Didn't approve ${dayMonth(vote.at)}`}</Status> : <Status tone={user.id === me.id ? "coral" : "neutral"}>Waiting</Status>}
          </View>
        </View>
      ))}

      {open ? (
        <View className="gap-item px-margin pt-group">
          {mine ? (
            <>
              <Text className="text-[15px] leading-[21px] text-muted-foreground">It joins the agreement as a new version when everyone else has approved. Until then nothing changes.</Text>
              <Button
                variant="quiet"
                onPress={() => {
                  const { undo } = act((x) => withdrawProposal(x, p.id, me.id, Date.now()));
                  toast.show({ message: "Proposal withdrawn", action: { label: "Undo", onPress: undo } });
                }}
              >
                Withdraw this proposal
              </Button>
            </>
          ) : myVote ? (
            <Text className="text-[15px] leading-[21px] text-muted-foreground">You've answered. It becomes a new version when everyone else has approved.</Text>
          ) : (
            <>
              <Text className="text-[15px] leading-[21px] text-foreground">If everyone approves, this becomes part of a new version of the agreement and the current version is kept in the history. Your answer is final once given.</Text>
              <Button className="min-h-[52px]" onPress={() => answer(true)}>
                Approve
              </Button>
              <Button variant="quiet" onPress={() => answer(false)}>
                Don't approve
              </Button>
            </>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}
