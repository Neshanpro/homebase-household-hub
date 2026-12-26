import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/hb/Text";
import { useThemeColors } from "@/lib/theme";
import { useToastClearance } from "@/lib/toast-clearance";

const BAR = 60;

/**
 * Quick view's bottom navigation, drawn to match the phone's: flat on the surface colour with a hairline above,
 * outline icons, and the chosen place filled ink navy with a bold label. No pill behind it.
 */
export function FlatTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  useToastClearance(BAR);
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", height: BAR + insets.bottom, paddingBottom: insets.bottom, backgroundColor: c.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const focused = state.index === index;
        const color = focused ? c.primary : c.mutedForeground;
        const label = options.title ?? route.name;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            onPress={() => {
              const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            }}
            style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", gap: 3 }}
            className="active:opacity-60"
          >
            {options.tabBarIcon?.({ focused, color, size: 24 })}
            <Text numberOfLines={1} allowFontScaling={false} className={focused ? "font-bold" : "font-medium"} style={{ fontSize: 12, lineHeight: 16, color }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
