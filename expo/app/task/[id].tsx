import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Answer, Avatar, Eyebrow, Fact, Line, SectionTitle, Status, Timeline, type Tone } from "@/components/hb/ui";
import { EmptyState } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { tick } from "@/lib/haptics";
import { firstName, longDate, repeatLabel, shortDay, stamp } from "@/lib/homebase/format";
import { originalAssignment, taskHistory } from "@/lib/homebase/history";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

const STATE: Record<L.TaskState, { label: string; tone: Tone }> = {
  suggested: { label: "Suggested, not accepted yet", tone: "accent" },
  declined: { label: "Declined", tone: "neutral" },
  done: { label: "Done", tone: "success" },
  open: { label: "To do", tone: "neutral" },
  notDone: { label: "Not done", tone: "neutral" },
};

/** One responsibility and its whole record: who it was first with, every handover and change of day, and its finish. */
export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, me, household, hid, today } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();

  const t = s.tasks.find((x) => x.id === id && x.householdId === hid);
  if (!t || !household) {
    return (
      <View className="flex-1 bg-background">
        <EmptyState systemImage="checklist" title="This responsibility isn't here" description="It may have been removed, or it belongs to another household." action={{ label: "Go back", onPress: () => router.back() }} />
      </View>
    );
  }

  const user = (uid: string) => s.users.find((u) => u.id === uid);
  const name = (uid: string | undefined) => (uid === me.id ? "You" : firstName(user(uid ?? "")?.name ?? "Someone"));
  const st = L.taskState(t, today);
  const tpl = t.templateId ? s.templates.find((x) => x.id === t.templateId) : undefined;
  const first = originalAssignment(s, t);
  const history = taskHistory(s, t.id, name);
  const asked = L.pendingHandover(s, t.id);
  const mine = t.assigneeId === me.id;
  const holder = user(t.assigneeId);
  const moved = first.assigneeId !== t.assigneeId || first.day !== t.day;
  const add = (kind: string) => router.push({ pathname: "/add", params: { kind, id: t.id } });
  // An answer given to someone else goes on the record as it is, with no Undo that would erase it.
  const record = (message: string, accept: boolean) => {
    tick();
    if (act((x) => L.answerHandover(x, t.id, me.id, accept, Date.now())).changed) toast.show({ message });
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}>
      <View className="gap-item px-margin pt-inset">
        <Status tone={STATE[st].tone}>{STATE[st].label}</Status>
        <Text accessibilityRole="header" className="font-display-heavy text-[28px] leading-[34px] text-primary">
          {t.title}
        </Text>
        {holder ? (
          <View className="flex-row items-center gap-stack">
            <Avatar user={holder} size={28} />
            <Text className="flex-1 text-[15px] leading-[20px] text-foreground">
              {st === "suggested" ? `Suggested to ${name(t.assigneeId).replace("You", "you")} by ${name(t.proposedBy).replace("You", "you")}` : `${mine ? "Yours" : `${name(t.assigneeId)}'s`}, ${st === "done" ? "finished" : "for"} ${st === "done" && t.doneAt ? stamp(t.doneAt) : longDate(t.day)}`}
            </Text>
          </View>
        ) : null}
      </View>

      {asked?.toAssigneeId === me.id && !t.doneAt ? (
        <View className="gap-item px-margin pt-group">
          <Text className="text-[15px] leading-[21px] text-foreground">{name(asked.requesterId)} asks you to take this over. It stays with {name(t.assigneeId).replace("You", "you")} unless you accept.</Text>
          <Answer subject={t.title} yes="Take it" no="Not now" onYes={() => record("It's yours now", true)} onNo={() => record(`It stays with ${name(t.assigneeId)}`, false)} />
        </View>
      ) : null}

      <SectionTitle>The arrangement</SectionTitle>
      <Fact label="With">{name(t.assigneeId)}</Fact>
      <Line />
      <Fact label="Day">{longDate(t.day)}</Fact>
      <Line />
      <Fact label="Repeats" detail={tpl?.status === "ended" ? "The repeat has ended. This one stays on the record." : undefined}>
        {tpl ? repeatLabel(tpl.repeat, tpl.startDay) : "One-off"}
      </Fact>
      {moved ? (
        <>
          <Line />
          <Fact label="First set" detail="Kept as it was first arranged, whatever changed later.">{`${name(first.assigneeId)}, ${shortDay(first.day)}`}</Fact>
        </>
      ) : null}

      <SectionTitle>History</SectionTitle>
      {history.length === 0 ? (
        <Text className="px-margin text-[15px] leading-[21px] text-muted-foreground">Nothing has been asked of this yet. Every handover and change of day is listed here, with who asked, who answered and when.</Text>
      ) : (
        <>
          <Eyebrow className="px-margin pb-item">Oldest first. Nothing here can be edited.</Eyebrow>
          <Timeline entries={history} />
        </>
      )}

      {mine && (st === "open" || st === "notDone") ? (
        <View className="gap-item px-margin pt-stack">
          <Button variant="tinted" onPress={() => add("move")}>
            Move to another day
          </Button>
          {asked ? null : (
            <Button variant="ghost" onPress={() => add("handover")}>
              Ask someone to take it
            </Button>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}
