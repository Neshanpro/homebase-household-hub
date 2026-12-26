import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";

import { openAdd } from "@/components/hb/actions";
import { Text } from "@/components/hb/Text";
import { Avatar, Card, Icon, Line, NavRow, NoHouse, ScreenHeader, useTabBottom } from "@/components/hb/ui";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { success } from "@/lib/haptics";
import { firstName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { needsSignature, scoped, signAgreement } from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import { readable } from "@/lib/layout";
import { display, useThemeColors } from "@/lib/theme";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const adopted = (at: number) => {
  const d = new Date(at);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

export default function AgreementScreen() {
  const { s, me, household, hid, members } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const toast = useToast();

  if (!household) return <NoHouse />;

  const agreement = s.agreements.find((a) => a.householdId === hid);
  const propose = () => openAdd("clause");
  const open = scoped(s.proposals, hid).filter((p) => p.status === "open");
  const mineToAnswer = open.filter((p) => p.fromId !== me.id && !p.votes.some((v) => v.userId === me.id)).length;
  const hasText = Boolean(agreement && agreement.clauses.length > 0);
  const unsigned = agreement ? members.filter((m) => needsSignature(agreement, m.user.id)) : [];
  const pendingNames = unsigned.map((m) => (m.user.id === me.id ? "you" : firstName(m.user.name)));

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Household Agreement" actions={[{ label: "Earlier versions", onPress: () => router.push("/versions") }, { label: "Propose a change", onPress: propose }]} />
      <ScrollView contentContainerStyle={[readable, { paddingBottom: bottom }]} showsVerticalScrollIndicator={false}>
        {hasText && agreement ? (
          <>
            <Card>
              <View className="flex-row items-center gap-item p-inset">
                <Icon name="doc.text" size={26} color={c.foreground} />
                <View className="flex-1">
                  <Text className="text-[17px] font-bold leading-[22px] text-foreground">Version {agreement.version}.0</Text>
                  <Text className="text-[13px] leading-[18px] text-label">Adopted {adopted(agreement.updatedAt)}</Text>
                </View>
                <View className="rounded-full bg-success/[0.16] px-[12px] py-[4px]">
                  <Text className="text-[13px] font-bold leading-[18px] text-success">Active</Text>
                </View>
              </View>
            </Card>

            <View className="gap-stack px-margin pt-inset">
              <View className="flex-row gap-stack" accessible accessibilityLabel={`Members: ${members.map((m) => m.user.name).join(", ")}`}>
                {members.map((m) => (
                  <View key={m.user.id} style={{ opacity: unsigned.includes(m) ? 0.4 : 1 }}>
                    <Avatar user={m.user} size={34} />
                  </View>
                ))}
              </View>
              <Text className="text-[15px] leading-[21px] text-foreground">{unsigned.length === 0 ? "Approved by all members" : `Waiting for ${pendingNames.join(" and ")} to approve`}</Text>
              {needsSignature(agreement, me.id) ? (
                <Button
                  className="self-start"
                  onPress={() => {
                    success();
                    act((x) => signAgreement(x, hid, me.id, Date.now()));
                    toast.show({ message: `You approved version ${agreement.version}.0` });
                  }}
                >
                  Approve
                </Button>
              ) : null}
            </View>

            <Text className="px-margin pb-inset pt-inset text-[15px] leading-[21px] text-muted-foreground">A shared understanding for our home, not a legal contract.</Text>

            <Card>
              {agreement.clauses.map((cl, i) => (
                <View key={cl.id}>
                  {i ? <Line inset={16} /> : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${i + 1}. ${cl.title}. Read it or propose a change`}
                    onPress={() => router.push({ pathname: "/clause/[id]", params: { id: cl.id } })}
                    className="min-h-[56px] flex-row items-center gap-item px-inset active:bg-secondary"
                  >
                    <Text style={{ fontFamily: display.bold, fontSize: 17, lineHeight: 22, width: 24, color: c.foreground, fontVariant: ["tabular-nums"] }}>{i + 1}.</Text>
                    <Text className="flex-1 text-[17px] font-semibold leading-[22px] text-foreground">{cl.title}</Text>
                    <Icon name="chevron.right" size={20} />
                  </Pressable>
                </View>
              ))}
            </Card>
          </>
        ) : (
          <View className="gap-stack px-margin pb-inset">
            <Text className="font-display text-[22px] leading-[28px] text-foreground">No agreement yet</Text>
            <Text className="text-[15px] leading-[21px] text-muted-foreground">Anyone here can propose a point. It joins the agreement once everyone else approves it.</Text>
          </View>
        )}

        <Pressable accessibilityRole="button" onPress={propose} className="mx-inset mt-inset min-h-[52px] flex-row items-center gap-item rounded-card bg-accent/[0.10] px-inset active:bg-accent/20 dark:bg-accent/[0.16]">
          <Icon name="pencil" size={20} color={c.primary} />
          <Text className="text-[17px] font-semibold leading-[22px] text-primary">{hasText ? "Propose a change" : "Propose the first point"}</Text>
        </Pressable>

        {open.length > 0 ? (
          <Card className="mt-item">
            <NavRow icon="bubble.left" label="Proposals" sub={mineToAnswer ? (mineToAnswer === 1 ? "One is waiting for your answer" : `${mineToAnswer} are waiting for your answer`) : "Waiting for everyone to answer"} detail={String(open.length)} onPress={() => router.push("/proposals")} />
          </Card>
        ) : null}
      </ScrollView>
    </View>
  );
}
