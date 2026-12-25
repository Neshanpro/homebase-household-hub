import { router, Stack } from "expo-router";
import { type SFSymbol, SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import Svg, { Polygon } from "react-native-svg";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { EmptyState, platformStackOptions } from "@/components/native";
import { symbolProps } from "@/lib/symbols";
import { display, palette, space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { User } from "@/lib/homebase/types";

export function Icon({ name, size = 22, color }: { name: string; size?: number; color?: string }) {
  const c = useThemeColors();
  return <SymbolView {...symbolProps(name as SFSymbol)} size={size} tintColor={color ?? c.mutedForeground} />;
}

/** A person: their initials on their own colour. */
export function Avatar({ user, size = 36 }: { user: User; size?: number }) {
  return (
    <View
      accessibilityLabel={user.name}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: user.color, alignItems: "center", justifyContent: "center" }}
    >
      <Text allowFontScaling={false} style={{ fontFamily: display.bold, fontSize: size * 0.38, color: palette.light.foreground }}>
        {user.initials}
      </Text>
    </View>
  );
}

/** The house-number plate: a fired-clay tile in the shape of a house, carrying what is on the door. */
export function Plate({ number, size = 48 }: { number: string; size?: number }) {
  const c = useThemeColors();
  const short = number.length <= 2;
  return (
    <View accessibilityLabel={`Number ${number}`} style={{ width: size, height: size, alignItems: "center", justifyContent: "flex-end" }}>
      <Svg width={size} height={size} viewBox="0 0 48 48" style={{ position: "absolute", top: 0, left: 0 }}>
        <Polygon points="24,5 43,19 43,43 5,43 5,19" fill={c.tile} stroke={c.tile} strokeWidth={6} strokeLinejoin="round" />
      </Svg>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={{ fontFamily: display.heavy, fontSize: size * (short ? 0.42 : 0.3), lineHeight: size * 0.52, marginBottom: size * 0.1, color: c.tileForeground }}
      >
        {number}
      </Text>
    </View>
  );
}

export function SectionTitle({ children, action, className }: { children: string; action?: ReactNode; className?: string }) {
  return (
    <View className={cn("mb-stack mt-group min-h-[44px] flex-row items-center px-margin", className)}>
      <Text accessibilityRole="header" className="flex-1 font-display text-[22px] leading-[28px] text-foreground">
        {children}
      </Text>
      {action}
    </View>
  );
}

/** A round tick box, 44 pt to the touch. */
export function Check({ done, onPress, label }: { done: boolean; onPress: () => void; label: string }) {
  const c = useThemeColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      aria-checked={done}
      accessibilityLabel={label}
      onPress={onPress}
      className="h-[44px] w-[44px] items-center justify-center active:opacity-60"
    >
      <View
        style={{ width: 26, height: 26, borderRadius: 13, borderWidth: done ? 0 : 2, borderColor: c.mutedForeground, backgroundColor: done ? c.primary : "transparent", alignItems: "center", justifyContent: "center" }}
      >
        {done ? <Icon name="checkmark" size={16} color={c.primaryForeground} /> : null}
      </View>
    </Pressable>
  );
}

/** A hairline between two touching rows, from the text edge to the trailing edge. */
export function Line({ inset = space.margin }: { inset?: number }) {
  return <View className="h-hairline bg-border" style={{ marginLeft: inset }} />;
}

/** A row that opens something. */
export function NavRow({ icon, label, detail, onPress }: { icon: string; label: string; detail?: string; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-[56px] flex-row items-center gap-item px-margin active:bg-secondary">
      <Icon name={icon} size={24} color={c.primary} />
      <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{label}</Text>
      {detail ? <Text className="text-[15px] text-muted-foreground">{detail}</Text> : null}
      <Icon name="chevron.right" size={20} />
    </Pressable>
  );
}

/** Showing appreciation for someone's finished contribution: a heart, 44 pt to the touch. */
export function Appreciate({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  const c = useThemeColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={label}
      onPress={onPress}
      className="h-[44px] w-[44px] items-center justify-center active:opacity-60"
    >
      <Icon name={on ? "heart.fill" : "heart"} size={24} color={on ? c.clay : c.mutedForeground} />
    </Pressable>
  );
}

/** Bottom room a tab screen's scroll needs: the floating bar in Quick view, a little air on the phone. */
export function useTabBottom(): number {
  return useTabBarClearance() + space.group;
}

/** The native bar and large title for a tab's own stack. */
export function TabStack({ title }: { title: string }) {
  const c = useThemeColors();
  return (
    <Stack
      screenOptions={{
        ...platformStackOptions,
        headerShown: true,
        headerLargeTitleEnabled: true,
        headerShadowVisible: false,
        title,
        headerStyle: Platform.OS === "web" ? { backgroundColor: c.background } : undefined,
        headerTitleStyle: { fontFamily: display.bold, color: c.foreground },
        headerLargeTitleStyle: { fontFamily: display.bold, color: c.foreground },
        contentStyle: { backgroundColor: c.background },
      }}
    />
  );
}

/** Shown in place of a household screen when the person belongs to no household. */
export function NoHouse() {
  return (
    <View className="flex-1 bg-background">
      <EmptyState
        title="You're not in a household"
        description="Your account is still here. Join a home with its code, or start a new one."
        action={{ label: "Find a household", onPress: () => router.push("/households") }}
      />
    </View>
  );
}
