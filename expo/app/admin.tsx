import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Text } from "@/components/hb/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { confirm } from "@/components/hb/Confirm";
import { Avatar, Card, Line, NavRow, NoHouse, Plate, SectionTitle } from "@/components/hb/ui";
import { MenuButton } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { firstName, monthYear } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import { newInviteCode, removeMember, setRole } from "@/lib/homebase/logic";
import { act, resetDemo, useStatus } from "@/lib/homebase/store";
import { readable } from "@/lib/layout";
import { display, useThemeColors } from "@/lib/theme";

export default function Admin() {
  const { me, household, hid, admin, members } = useHouse();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();
  const { saving } = useStatus();
  const [busy, setBusy] = useState(false);

  if (!household) return <NoHouse />;

  const admins = members.filter((m) => m.membership.role === "admin").length;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}
    >
      <View className="flex-row items-center gap-item px-margin pt-inset">
        <Plate number="" size={56} />
        <View className="flex-1">
          <Text className="font-display-heavy text-[28px] leading-[34px] text-primary">{household.name}</Text>
          <Text className="text-[15px] leading-[20px] text-muted-foreground">Since {monthYear(household.createdAt)}</Text>
        </View>
        {admin ? (
          <Button variant="tinted" onPress={() => router.push({ pathname: "/add", params: { kind: "rename" } })}>
            Change
          </Button>
        ) : null}
      </View>
      <Text className="px-margin pt-inset text-[15px] leading-[21px] text-muted-foreground">
        {admin
          ? "As an admin you look after who lives here and the household's details. Responsibilities, offers, promises and the agreement belong to everyone equally."
          : "Admins look after who lives here and the household's details. Everything else belongs to everyone equally."}
      </Text>

      <SectionTitle>Invite code</SectionTitle>
      <View className="flex-row items-center gap-item px-margin">
        <Text selectable className="flex-1" style={{ fontFamily: display.heavy, fontSize: 28, lineHeight: 34, letterSpacing: 2, color: c.foreground }}>
          {household.inviteCode}
        </Text>
        {admin ? (
          <Button
            variant="ghost"
            onPress={() => {
              const { undo } = act((x) => newInviteCode(x, hid, me.id));
              toast.show({ message: "New code made. The old one no longer works.", action: { label: "Undo", onPress: undo } });
            }}
          >
            New code
          </Button>
        ) : null}
      </View>
      <Text className="px-margin pt-stack text-[15px] leading-[20px] text-muted-foreground">Give this to someone moving in. They join with it from their own account.</Text>

      <SectionTitle>People</SectionTitle>
      {members.map(({ user, membership }, i) => {
        const isMe = user.id === me.id;
        const isAdmin = membership.role === "admin";
        const lastAdmin = isAdmin && admins === 1;
        return (
          <View key={user.id} style={{ zIndex: members.length - i }}>
            {i ? <Line inset={20 + 36 + 12} /> : null}
            <View className="min-h-[64px] flex-row items-center gap-item px-margin">
              <Avatar user={user} />
              <View className="flex-1">
                <Text className="text-[17px] leading-[22px] text-foreground">{isMe ? `${user.name} (you)` : user.name}</Text>
                <Text className="text-[13px] leading-[18px] text-label">
                  {isAdmin ? "Admin" : "Member"} since {monthYear(membership.joinedAt)}
                </Text>
              </View>
              {admin && !(isMe && lastAdmin) ? (
                <MenuButton
                  label="Manage"
                  actions={[
                    ...(lastAdmin
                      ? []
                      : [
                          {
                            label: isAdmin ? "Make member" : "Make admin",
                            onPress: () => {
                              const { undo } = act((x) => setRole(x, hid, me.id, user.id, isAdmin ? "member" : "admin"));
                              toast.show({ message: `${isMe ? "You are" : `${firstName(user.name)} is`} now ${isAdmin ? "a member" : "an admin"}`, action: { label: "Undo", onPress: undo } });
                            },
                          },
                        ]),
                    ...(isMe
                      ? []
                      : [
                          {
                            label: "Remove from household",
                            destructive: true,
                            onPress: () => {
                              const { undo } = act((x) => removeMember(x, hid, me.id, user.id, Date.now()));
                              toast.show({ message: `${firstName(user.name)} removed from this household`, action: { label: "Undo", onPress: undo } });
                            },
                          },
                        ]),
                  ]}
                />
              ) : null}
            </View>
          </View>
        );
      })}

      <SectionTitle>Your account</SectionTitle>
      <Card>
        <NavRow icon="house" label="Your households" sub="Switch, join, start or leave a household" onPress={() => router.push("/households")} />
      </Card>

      <SectionTitle>Demo data</SectionTitle>
      <Text className="px-margin text-[15px] leading-[20px] text-muted-foreground">
        This is the demo: the people, responsibilities, offers and promises are examples, kept on this phone only.{" "}
        {saving === "saving" ? "Saving…" : saving === "error" ? "Your last change isn't saved yet." : "Everything is saved on this phone."}
      </Text>
      <Card className="mt-item">
        <NavRow icon="doc.text" label="Saved copies" sub="Safety copies and data from earlier versions" onPress={() => router.push("/copies")} />
      </Card>
      <View className="flex-row flex-wrap gap-stack px-margin pt-item">
        <Button
          variant="tinted"
          disabled={busy}
          onPress={async () => {
            const ok = await confirm({
              title: "Start the demo again?",
              body: "This replaces the demo on this phone, every household in it and everything you changed, with fresh examples. A safety copy of what is here now is made and checked first; you can open it again from Saved copies. Only the demo is replaced.",
              confirm: "Start again",
              destructive: true,
            });
            if (!ok) return;
            setBusy(true);
            const r = await resetDemo();
            setBusy(false);
            toast.show({
              message:
                r === "done"
                  ? "Demo started again. What was here before is kept under Saved copies."
                  : r === "noCopy"
                    ? "Nothing was changed: a safety copy couldn't be made first."
                    : "The fresh demo is showing, but couldn't be saved on this phone yet.",
            });
          }}
        >
          Start the demo again
        </Button>
      </View>
    </ScrollView>
  );
}
