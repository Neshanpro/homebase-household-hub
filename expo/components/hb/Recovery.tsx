import { StyleSheet, View } from "react-native";
import { Text } from "@/components/hb/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { restoreExamples, retryLoad, useStorage } from "@/lib/homebase/store";

/**
 * Shown over the app when what is saved on this phone could not be read. Nothing has been changed or removed:
 * the person either tries again or chooses, themselves, to start from the examples.
 */
export function Recovery() {
  const storage = useStorage();
  const insets = useSafeAreaInsets();
  if (storage !== "unreadable") return null;
  return (
    <View
      accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]}
      className="justify-between bg-background px-margin"
    >
      <View className="gap-item">
        <Text className="font-display text-[28px] leading-[34px] text-foreground">We couldn't open what's saved on this phone.</Text>
        <Text className="text-[17px] leading-[24px] text-foreground">
          Nothing has been deleted. Your saved households, responsibilities, offers and promises are still on this phone, exactly as they were, and a safe copy has been kept.
        </Text>
        <Text className="text-[15px] leading-[21px] text-muted-foreground">
          You can try again, or start from the example data on this phone. Starting from the examples leaves the saved copy where it is.
        </Text>
      </View>
      <View className="gap-stack">
        <Button className="min-h-[52px]" onPress={retryLoad}>
          Try again
        </Button>
        <Button variant="tinted" className="min-h-[52px]" onPress={restoreExamples}>
          Restore example data
        </Button>
      </View>
    </View>
  );
}
