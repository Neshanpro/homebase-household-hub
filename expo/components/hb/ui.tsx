import { router, Stack } from "expo-router";
import { type SFSymbol, SymbolView } from "expo-symbols";
import { type ReactNode, useEffect } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { EmptyState, platformStackOptions } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useReduceMotion } from "@/lib/motion";
import { symbolProps } from "@/lib/symbols";
import { display, palette, radius, space, useDepth, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { stamp } from "@/lib/homebase/format";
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

/** The household's number, as on the door: ink navy with the numerals in the display face. */
export function Plate({ number, size = 48 }: { number: string; size?: number }) {
  const short = number.length <= 2;
  return (
    <View
      accessibilityLabel={`Number ${number}`}
      className="items-center justify-center bg-primary"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.24) }}
    >
      <Text allowFontScaling={false} numberOfLines={1} className="text-primary-foreground" style={{ fontFamily: display.heavy, fontSize: size * (short ? 0.44 : 0.32), lineHeight: size * 0.56 }}>
        {number}
      </Text>
    </View>
  );
}

export function SectionTitle({ children, action, className }: { children: string; action?: ReactNode; className?: string }) {
  return (
    <View className={cn("mb-inline mt-group min-h-[44px] flex-row items-center px-margin", className)}>
      <Text accessibilityRole="header" className="flex-1 font-display text-[22px] leading-[28px] text-foreground">
        {children}
      </Text>
      {action}
    </View>
  );
}

/** The sentence that opens a screen: where things stand, in the display face. */
export function Lede({ children, detail }: { children: string; detail?: string }) {
  return (
    <View className="gap-inline px-margin pb-inset pt-stack">
      <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-primary">
        {children}
      </Text>
      {detail ? <Text className="text-[15px] leading-[21px] text-muted-foreground">{detail}</Text> : null}
    </View>
  );
}

/** A plain sentence of supporting text under a heading. */
export function Note({ children, className }: { children: string; className?: string }) {
  return <Text className={cn("px-margin pb-item text-[13px] leading-[18px] text-label", className)}>{children}</Text>;
}

/** Two people in one arrangement, the second tucked behind the first. `ground` is the colour they sit on. */
export function Pair({ a, b, size = 36, ground }: { a: User; b?: User; size?: number; ground: string }) {
  return (
    <View className="flex-row items-center">
      <Avatar user={a} size={size} />
      {b ? (
        <View style={{ marginLeft: -Math.round(size / 4), borderRadius: size, borderWidth: 2, borderColor: ground }}>
          <Avatar user={b} size={size - 4} />
        </View>
      ) : null}
    </View>
  );
}

/** One line of a record: a label and what it is. */
export function Fact({ label, children, detail }: { label: string; children: string; detail?: string }) {
  return (
    <View className="min-h-[48px] flex-row gap-item px-margin py-item">
      <Text className="w-[96px] text-[15px] leading-[22px] text-muted-foreground">{label}</Text>
      <View className="flex-1">
        <Text className="text-[17px] leading-[22px] text-foreground">{children}</Text>
        {detail ? <Text className="text-[13px] leading-[18px] text-label">{detail}</Text> : null}
      </View>
    </View>
  );
}

export type Tone = "neutral" | "accent" | "success" | "warning" | "coral";

/** Where something stands, in a word. A coloured mark only when the state asks for attention or is settled; a neutral
 *  state is plain text. Coral is kept for "waiting for you" and appreciation. */
export function Status({ tone = "neutral", children }: { tone?: Tone; children: string }) {
  const c = useThemeColors();
  const color = { neutral: c.mutedForeground, accent: c.accent, success: c.success, warning: c.warning, coral: c.coralInk }[tone];
  return (
    <View className="flex-row items-center gap-[6px]">
      {tone === "neutral" ? null : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />}
      <Text className="text-[13px] font-semibold leading-[18px] text-label">{children}</Text>
    </View>
  );
}

/** A surface for one object: an offer, a proposal. Sections of a screen sit on the ground, not in one of these. */
export function Panel({ children, className, onPress, label }: { children: ReactNode; className?: string; onPress?: () => void; label?: string }) {
  const depth = useDepth();
  if (!onPress) return <View className={cn("rounded-card bg-card p-inset", className)} style={depth}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className={cn("rounded-card bg-card p-inset active:bg-secondary", className)} style={depth}>
      {children}
    </Pressable>
  );
}

/** Two answers to a request, side by side: the agreeing one first. */
export function Answer({ yes, no, onYes, onNo, subject }: { yes: string; no: string; onYes: () => void; onNo: () => void; subject: string }) {
  return (
    <View className="flex-row gap-stack">
      <Button accessibilityLabel={`${yes}: ${subject}`} onPress={onYes}>
        {yes}
      </Button>
      <Button variant="quiet" accessibilityLabel={`${no}: ${subject}`} onPress={onNo}>
        {no}
      </Button>
    </View>
  );
}

/** A tick box, 44 pt to the touch. */
export function Check({ done, onPress, label }: { done: boolean; onPress: () => void; label: string }) {
  const c = useThemeColors();
  const reduce = useReduceMotion();
  // The tick settles in over 180 ms; with reduced motion it simply appears.
  const filled = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    filled.value = reduce ? (done ? 1 : 0) : withTiming(done ? 1 : 0, { duration: 180, easing: Easing.out(Easing.cubic) });
  }, [done, reduce, filled]);
  const fill = useAnimatedStyle(() => ({ opacity: filled.value, transform: [{ scale: 0.7 + 0.3 * filled.value }] }));
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      aria-checked={done}
      accessibilityLabel={label}
      onPress={onPress}
      className="h-[44px] w-[44px] items-center justify-center active:opacity-60"
    >
      <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: c.mutedForeground }}>
        <Animated.View style={[{ position: "absolute", top: -1.5, left: -1.5, width: 24, height: 24, borderRadius: 7, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }, fill]}>
          <Icon name="checkmark" size={16} color={c.primaryForeground} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** A hairline between two touching rows, from the text edge to the trailing edge. */
export function Line({ inset = space.margin }: { inset?: number }) {
  return <View className="h-hairline bg-foreground/[0.12]" style={{ marginLeft: inset }} />;
}

/** A row that opens something. */
export function NavRow({ icon, label, detail, onPress }: { icon: string; label: string; detail?: string; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-[56px] flex-row items-center gap-item px-margin active:bg-secondary">
      <Icon name={icon} size={22} color={c.primary} />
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
      <Icon name={on ? "heart.fill" : "heart"} size={22} color={on ? c.coralInk : c.mutedForeground} />
    </Pressable>
  );
}

/** One choice out of a few, as a row of equal segments with square-ish corners (not pills). */
export function Choice<T extends string | number>({ options, value, onChange, label }: { options: { label: string; value: T }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <View className="flex-row flex-wrap gap-stack" accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            aria-checked={on}
            onPress={() => onChange(o.value)}
            className={cn("min-h-[44px] min-w-[44px] items-center justify-center rounded-control border-hairline px-[14px] active:opacity-70", on ? "border-primary bg-primary" : "border-foreground/20 bg-card")}
            style={{ borderRadius: radius.control }}
          >
            <Text className={cn("text-[15px] leading-[20px]", on ? "font-semibold text-primary-foreground" : "text-foreground")}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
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
        headerTitleStyle: { fontFamily: display.bold, color: c.primary },
        headerLargeTitleStyle: { fontFamily: display.heavy, color: c.primary },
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
        systemImage="house"
        title="You're not in a household"
        description="Your account is still here. Join a home with its code, or start a new one."
        action={{ label: "Find a household", onPress: () => router.push("/households") }}
      />
    </View>
  );
}

/** A record of what happened, oldest first, on a rail: what, any detail, and when. Nothing in it can be edited. */
export function Timeline({ entries }: { entries: { key: string; at?: number; title: string; detail?: string; tone?: Tone }[] }) {
  const c = useThemeColors();
  const colors = { neutral: c.mutedForeground, accent: c.accent, success: c.success, warning: c.warning, coral: c.coralInk };
  return (
    <View className="px-margin">
      {entries.map((e, i) => (
        <View key={e.key} className="flex-row gap-item">
          <View style={{ width: 12, alignItems: "center" }}>
            <View className="bg-foreground/[0.16]" style={{ width: 1, height: 7, opacity: i ? 1 : 0 }} />
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors[e.tone ?? "neutral"] }} />
            {i < entries.length - 1 ? <View className="bg-foreground/[0.16]" style={{ width: 1, flex: 1 }} /> : null}
          </View>
          <View className="flex-1 pb-inset">
            <Text className="text-[15px] leading-[21px] text-foreground">{e.title}</Text>
            {e.detail ? <Text className="text-[13px] leading-[18px] text-label">{e.detail}</Text> : null}
            {e.at ? <Text className="text-[13px] leading-[18px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>{stamp(e.at)}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** The stages something passes through, in order: finished ones ticked, the next one marked. */
export function Steps({ steps }: { steps: { label: string; detail?: string; done: boolean }[] }) {
  const c = useThemeColors();
  const next = steps.findIndex((x) => !x.done);
  return (
    <View className="flex-row">
      {steps.map((x, i) => (
        <View key={x.label} className="flex-1 gap-stack" accessible accessibilityLabel={`${x.label}: ${x.done ? (x.detail ?? "done") : i === next ? "next" : "not yet"}`}>
          <View className="flex-row items-center">
            <View
              style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: x.done ? c.primary : "transparent", borderWidth: x.done ? 0 : i === next ? 2 : 1.5, borderColor: i === next ? c.accent : c.border }}
            >
              {x.done ? <Icon name="checkmark" size={13} color={c.primaryForeground} /> : i === next ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent }} /> : null}
            </View>
            {i < steps.length - 1 ? <View className={cn("mx-[4px] h-[2px] flex-1", steps[i + 1].done ? "bg-primary" : "bg-foreground/[0.14]")} /> : null}
          </View>
          <View className="pr-stack">
            <Text className={cn("text-[13px] leading-[18px]", x.done || i === next ? "font-semibold text-foreground" : "text-label")}>{x.label}</Text>
            {x.detail ? <Text className="text-[13px] leading-[18px] text-label">{x.detail}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}
