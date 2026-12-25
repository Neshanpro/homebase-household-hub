import { router } from "expo-router";
import { FlatList, Text, View } from "react-native";

import { Avatar, Icon, NoHouse, useTabBottom } from "@/components/hb/ui";
import { EmptyState, HeaderActions } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { success } from "@/lib/haptics";
import { dayMonth, firstName } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { needsSignature, signAgreement } from "@/lib/homebase/logic";
import { act } from "@/lib/homebase/store";
import { readable } from "@/lib/layout";
import { display, useThemeColors } from "@/lib/theme";

export default function AgreementScreen() {
  const { s, me, household, hid, admin, members } = useHouse();
  const bottom = useTabBottom();
  const c = useThemeColors();
  const toast = useToast();

  if (!household) return <NoHouse />;

  const agreement = s.agreements.find((a) => a.householdId === hid);
  const addClause = () => router.push({ pathname: "/add", params: { kind: "clause" } });
  const actions = admin ? [{ icon: "plus" as const, label: "Add to the agreement", onPress: addClause }] : [];

  if (!agreement || agreement.clauses.length === 0) {
    return (
      <View className="flex-1 bg-background">
        <HeaderActions actions={actions} />
        <EmptyState
          title="No agreement yet"
          description={admin ? "Write down what the house has agreed, one point at a time. Everyone signs it here." : "An admin of this household can write it. You'll sign it here."}
          action={admin ? { label: "Add the first point", onPress: addClause } : undefined}
        />
      </View>
    );
  }

  const signed = (userId: string) => !needsSignature(agreement, userId);
  const signedCount = members.filter((m) => signed(m.user.id)).length;
  const unsigned = members.filter((m) => !signed(m.user.id));
  const mine = agreement.signatures.find((x) => x.userId === me.id && x.version === agreement.version);
  const iNeedTo = needsSignature(agreement, me.id);

  const header = (
    <View style={readable} className="px-margin pb-stack pt-stack">
      <Text className="text-[15px] leading-[20px] text-muted-foreground">
        Version {agreement.version} · changed {dayMonth(agreement.updatedAt)}
      </Text>
      <View className="mt-inset flex-row items-center gap-item">
        <View className="flex-row">
          {members.map(({ user }, i) => (
            <View key={user.id} style={{ marginLeft: i ? -8 : 0, opacity: signed(user.id) ? 1 : 0.35, borderRadius: 20, borderWidth: 2, borderColor: c.background }}>
              <Avatar user={user} size={36} />
            </View>
          ))}
        </View>
        <Text className="flex-1 text-[15px] leading-[20px] text-foreground">
          {unsigned.length === 0
            ? "Everyone has signed"
            : `${signedCount} of ${members.length} signed. Waiting for ${unsigned.map((m) => (m.user.id === me.id ? "you" : firstName(m.user.name))).join(" and ")}.`}
        </Text>
      </View>
    </View>
  );

  const footer = (
    <View style={readable} className="px-margin pt-group">
      {iNeedTo ? (
        <Button
          className="min-h-[52px]"
          onPress={() => {
            success();
            act((x) => signAgreement(x, hid, me.id, Date.now()));
            toast.show({ message: `Signed version ${agreement.version}` });
          }}
        >
          {`Sign version ${agreement.version}`}
        </Button>
      ) : (
        <View className="flex-row items-center gap-stack">
          <Icon name="checkmark.circle.fill" size={22} color={c.primary} />
          <Text className="flex-1 text-[15px] leading-[20px] text-foreground">You signed this on {dayMonth(mine?.at ?? agreement.updatedAt)}</Text>
        </View>
      )}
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
        renderItem={({ item, index }) => (
          <View style={readable} className="flex-row gap-item px-margin pt-group">
            <Text style={{ fontFamily: display.heavy, fontSize: 28, lineHeight: 34, width: 36, color: c.clay, fontVariant: ["tabular-nums"] }}>{index + 1}</Text>
            <View className="flex-1 gap-inline pt-[5px]">
              <Text className="font-display text-[22px] leading-[28px] text-foreground">{item.title}</Text>
              <Text className="text-[17px] leading-[24px] text-foreground">{item.body}</Text>
            </View>
          </View>
        )}
      />
    </>
  );
}
