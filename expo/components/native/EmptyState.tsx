import { type SFSymbol, SymbolView } from "expo-symbols";
import { View } from "react-native";
import { Text } from "@/components/hb/Text";

import { Button } from "@/components/ui/Button";
import { symbolProps } from "@/lib/symbols";
import { display, radius, space, useThemeColors } from "@/lib/theme";

import type { EmptyStateProps } from "./types";

export function EmptyState({ title, systemImage, description, action }: EmptyStateProps) {
  const c = useThemeColors();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.group, gap: space.stack }}>
      {systemImage ? (
        <View style={{ width: 56, height: 56, borderRadius: radius.card, backgroundColor: c.secondary, alignItems: "center", justifyContent: "center", marginBottom: space.stack }}>
          <SymbolView {...symbolProps(systemImage as SFSymbol)} size={26} tintColor={c.primary} />
        </View>
      ) : null}
      <Text accessibilityRole="header" style={{ fontFamily: display.bold, fontSize: 22, lineHeight: 28, color: c.foreground, textAlign: "center" }}>
        {title}
      </Text>
      {description ? <Text style={{ fontSize: 15, lineHeight: 21, color: c.mutedForeground, textAlign: "center", maxWidth: 320 }}>{description}</Text> : null}
      {action ? (
        <Button className="mt-item" onPress={action.onPress}>
          {action.label}
        </Button>
      ) : null}
    </View>
  );
}
