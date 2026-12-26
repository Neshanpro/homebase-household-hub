import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/hb/Text";
import { Icon, Line, Menu, NoHouse, useTabBottom } from "@/components/hb/ui";
import { useHouse } from "@/lib/homebase/hooks";
import { availabilityCounts } from "@/lib/homebase/logic";
import { housePicture } from "@/lib/homebase/pictures";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

function Row({ icon, label, sub, onPress }: { icon: string; label: string; sub?: string; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={sub ? `${label}. ${sub}` : label} onPress={onPress} className="min-h-[64px] flex-row items-center gap-inset px-margin active:bg-secondary">
      <Icon name={icon} size={24} color={c.foreground} />
      <View className="flex-1">
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{label}</Text>
        {sub ? <Text className="text-[13px] leading-[18px] text-label">{sub}</Text> : null}
      </View>
      <Icon name="chevron.right" size={20} />
    </Pressable>
  );
}

export default function House() {
  const { s, household, hid, today, admin, members } = useHouse();
  const insets = useSafeAreaInsets();
  const bottom = useTabBottom();

  if (!household) return <NoHouse />;

  const admins = members.filter((m) => m.membership.role === "admin").length;
  const a = availabilityCounts(s, hid, today);
  const parts = [a.usual ? `${a.usual} usual` : "", a.more ? `${a.more} more` : "", a.limited ? `${a.limited} limited` : ""].filter(Boolean);

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ paddingBottom: bottom }} showsVerticalScrollIndicator={false}>
        <View>
          <Image source={housePicture} contentFit="cover" accessible={false} style={{ width: "100%", height: 200 + insets.top }} />
          {/* A soft shade under the status bar so the arrow reads on any part of the photo. */}
          <View className="absolute left-0 right-0 top-0 bg-black/20" style={{ height: insets.top + 56 }} />
          <View className="absolute left-[8px] right-[8px] flex-row items-center justify-between" style={{ top: insets.top + 2 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back to Today" onPress={() => router.navigate("/")} className="h-[44px] w-[44px] items-center justify-center active:opacity-60">
              <Icon name="arrow.left" size={24} color="#ffffff" />
            </Pressable>
            <Menu label="More" color="#ffffff" actions={[{ label: "Your households", onPress: () => router.push("/households") }, { label: "Say thanks", onPress: () => router.push({ pathname: "/add", params: { kind: "thanks" } }) }]} />
          </View>
        </View>
        <View style={readable}>
          <View className="gap-inline px-margin pb-inset pt-margin">
            <Text accessibilityRole="header" className="font-display-heavy text-[28px] leading-[34px] text-foreground">
              {household.name}
            </Text>
            <Text className="text-[15px] leading-[21px] text-muted-foreground">
              {members.length} {members.length === 1 ? "member" : "members"} · {admins} {admins === 1 ? "admin" : "admins"}
            </Text>
          </View>
          <Row icon="person.2" label="Members" onPress={() => router.push("/members")} />
          <Line />
          <Row icon="calendar" label="Availability" sub={parts.length ? `Today: ${parts.join(" · ")}` : "Nobody has said yet"} onPress={() => router.push("/availability")} />
          <Line />
          <Row icon="clock" label="Recent activity" onPress={() => router.push("/activity")} />
          <Line />
          <Row icon="heart" label="Appreciation" onPress={() => router.push("/appreciation")} />
          <Line />
          <Row icon="gearshape" label={admin ? "Household settings" : "Household details"} onPress={() => router.push("/admin")} />
        </View>
      </ScrollView>
    </View>
  );
}
