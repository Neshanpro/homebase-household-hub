import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Copies } from "@/components/hb/Copies";
import { Text } from "@/components/hb/Text";
import { readable } from "@/lib/layout";
import { useThemeColors } from "@/lib/theme";

export default function SavedCopies() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={[readable, { paddingHorizontal: 20, paddingBottom: insets.bottom + 32, gap: 16 }]}>
      <Text className="text-[15px] leading-[21px] text-muted-foreground">
        Before the app replaces anything saved on this phone, it keeps a copy and checks the copy can be read back. Data saved by earlier versions of the app is never written over either. All of it is listed here.
      </Text>
      <Copies />
    </ScrollView>
  );
}
