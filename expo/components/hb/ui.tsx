import { Image } from "expo-image";
import { router, Stack } from "expo-router";
import type { NativeStackHeaderProps } from "expo-router/native-stack";
import { type SFSymbol, SymbolView } from "expo-symbols";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, useWindowDimensions, View, type ViewInstance } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/hb/Text";
import { EmptyState } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { tick } from "@/lib/haptics";
import { stamp } from "@/lib/homebase/format";
import { portraitOf } from "@/lib/homebase/pictures";
import { act } from "@/lib/homebase/store";
import type { State, User } from "@/lib/homebase/types";
import { readable } from "@/lib/layout";
import { useReduceMotion } from "@/lib/motion";
import { symbolProps } from "@/lib/symbols";
import { useToastClearance } from "@/lib/toast-clearance";
import { display, palette, radius, space, useDepth, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function Icon({ name, size = 22, color }: { name: string; size?: number; color?: string }) {
  const c = useThemeColors();
  return <SymbolView {...symbolProps(name as SFSymbol)} size={size} tintColor={color ?? c.mutedForeground} />;
}

/** A person: their portrait where the app has one (the example members), otherwise their initials on their own colour. */
export function Avatar({ user, size = 36 }: { user: User; size?: number }) {
  const portrait = portraitOf(user);
  if (portrait) {
    return <Image accessibilityLabel={user.name} source={portrait} contentFit="cover" style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: user.color }} />;
  }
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
  // A household known by its name alone has no number to show.
  if (!number) {
    return (
      <View className="items-center justify-center bg-primary" style={{ width: size, height: size, borderRadius: Math.round(size * 0.24) }}>
        <Icon name="house.fill" size={size * 0.5} color={palette.light.primaryForeground} />
      </View>
    );
  }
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

/**
 * A tick box, 44 pt to the touch. `square` fills ink navy when ticked; `round` is an open circle that becomes a green
 * square tick when done.
 */
export function Check({ done, onPress, label, shape = "square" }: { done: boolean; onPress: () => void; label: string; shape?: "square" | "round" }) {
  const c = useThemeColors();
  const round = shape === "round";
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
      <View style={{ width: 24, height: 24, borderRadius: round ? 12 : 6, borderWidth: 1.5, borderColor: c.mutedForeground }}>
        <Animated.View style={[{ position: "absolute", top: -1.5, left: -1.5, width: 24, height: 24, borderRadius: 6, backgroundColor: round ? c.success : c.primary, alignItems: "center", justifyContent: "center" }, fill]}>
          <Icon name="checkmark" size={16} color={round ? c.background : c.primaryForeground} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** A hairline between two touching rows, from the text edge to the trailing edge. */
export function Line({ inset = space.margin }: { inset?: number }) {
  return <View className="h-hairline bg-foreground/[0.12]" style={{ marginLeft: inset }} />;
}

/** A row that opens something: an icon, a label, an optional line under it or value beside it, and a chevron. */
export function NavRow({ icon, label, detail, sub, onPress, lead }: { icon?: string; label: string; detail?: string; sub?: string; onPress: () => void; lead?: ReactNode }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[label, sub, detail].filter(Boolean).join(". ")} onPress={onPress} className="min-h-[60px] flex-row items-center gap-item px-inset py-stack active:bg-secondary">
      {lead ?? (icon ? <Icon name={icon} size={22} color={c.primary} /> : null)}
      <View className="flex-1">
        <Text className="text-[17px] leading-[22px] text-foreground">{label}</Text>
        {sub ? <Text className="text-[13px] leading-[18px] text-label">{sub}</Text> : null}
      </View>
      {detail ? <Text className="text-[15px] font-semibold text-foreground">{detail}</Text> : null}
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

/** Bottom room a tab screen's scroll needs above the tab bar, which sits under the content on every platform. */
export function useTabBottom(): number {
  return space.group;
}

/** A tab's own stack. Each tab screen draws its header itself (`ScreenHeader`), so the native bar is off. */
export function TabStack({ title }: { title: string }) {
  const c = useThemeColors();
  return <Stack screenOptions={{ headerShown: false, title, contentStyle: { backgroundColor: c.background } }} />;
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

// ---------- the app's own header, menu, tabs and actions ----------

export type MenuAction = { label: string; onPress: () => void; destructive?: boolean };

/**
 * An overflow menu: three dots that open a short list beside them. Drawn by the app itself so it looks and behaves
 * the same on the phone and in Quick view, and never sits under the rows that follow it.
 */
export function Menu({ label, actions, color, icon = "ellipsis.vertical" }: { label: string; actions: MenuAction[]; color?: string; icon?: string }) {
  const c = useThemeColors();
  const win = useWindowDimensions();
  const anchor = useRef<ViewInstance>(null);
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  const height = actions.length * 48 + 16;
  const open = () => {
    tick();
    anchor.current?.measureInWindow((x, y, w, h) => {
      const below = y + h + height < win.height - 24;
      setAt({ top: below ? y + h - 6 : Math.max(24, y - height + 6), right: Math.max(8, win.width - (x + w)) });
    });
  };
  const close = () => setAt(null);
  return (
    <>
      <Pressable ref={anchor} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: Boolean(at) }} onPress={open} className="h-[44px] w-[44px] items-center justify-center active:opacity-60">
        <Icon name={icon} size={22} color={color ?? c.foreground} />
      </Pressable>
      <Modal transparent visible={Boolean(at)} animationType="fade" onRequestClose={close}>
        <Pressable accessibilityLabel="Close menu" onPress={close} style={StyleSheet.absoluteFill} />
        {at ? (
          <View accessibilityRole="menu" className="rounded-card bg-card py-stack" style={{ position: "absolute", top: at.top, right: at.right, minWidth: 220, maxWidth: win.width - 16, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, boxShadow: "0 10px 30px rgba(12,18,40,0.20)" }}>
            {actions.map((a) => (
              <Pressable
                key={a.label}
                accessibilityRole="menuitem"
                onPress={() => {
                  close();
                  a.onPress();
                }}
                className="min-h-[48px] justify-center px-inset active:bg-secondary"
              >
                <Text className={cn("text-[17px] leading-[22px]", a.destructive ? "text-destructive" : "text-foreground")}>{a.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Modal>
    </>
  );
}

function BackButton({ onPress, label, icon = "arrow.left", color }: { onPress: () => void; label: string; icon?: string; color?: string }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="h-[44px] w-[44px] items-center justify-center active:opacity-60">
      <Icon name={icon} size={24} color={color ?? c.foreground} />
    </Pressable>
  );
}

/**
 * The header every screen shares: a back arrow top left, an overflow menu top right, and the screen's large title
 * under them. On a tab's own screen the arrow returns to Today.
 */
export function ScreenHeader({ title, back = "today", actions, right }: { title?: string; back?: "today" | "back" | null; actions?: MenuAction[]; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="bg-background" style={{ paddingTop: insets.top }}>
      <View className="h-[48px] flex-row items-center justify-between px-[8px]">
        {back ? <BackButton label={back === "today" ? "Back to Today" : "Back"} onPress={() => (back === "today" ? router.navigate("/") : router.back())} /> : <View className="w-[44px]" />}
        <View className="flex-row items-center">
          {right}
          {actions?.length ? <Menu label="More" actions={actions} /> : null}
        </View>
      </View>
      {title ? (
        <Text accessibilityRole="header" className="px-margin pb-item font-display-heavy text-[28px] leading-[34px] text-foreground">
          {title}
        </Text>
      ) : null}
    </View>
  );
}

/** The same header for screens opened on top of a tab; a sheet gets a compact one with a close mark. */
export function StackHeader({ options, back, navigation }: NativeStackHeaderProps) {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const right = options.headerRight?.({ tintColor: c.foreground, canGoBack: Boolean(back) });
  const title = typeof options.title === "string" ? options.title : "";
  if (options.presentation === "formSheet") {
    return (
      <View className="flex-row items-center gap-inline bg-background px-[8px] pb-inline pt-item">
        <BackButton label="Close" icon="xmark" onPress={navigation.goBack} />
        <Text accessibilityRole="header" numberOfLines={1} className="flex-1 font-display text-[22px] leading-[28px] text-foreground">
          {title}
        </Text>
      </View>
    );
  }
  return (
    <View className="bg-background" style={{ paddingTop: insets.top }}>
      <View className="h-[48px] flex-row items-center justify-between px-[8px]">
        {back ? <BackButton label="Back" onPress={navigation.goBack} /> : <View className="w-[44px]" />}
        <View className="flex-row items-center">{right}</View>
      </View>
      {title ? (
        <Text accessibilityRole="header" className="px-margin pb-item font-display-heavy text-[28px] leading-[34px] text-foreground">
          {title}
        </Text>
      ) : null}
    </View>
  );
}

/** Tabs within a screen: plain labels with a line under the chosen one. */
export function UnderlineTabs<T extends string>({ options, value, onChange }: { options: { label: string; value: T }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View accessibilityRole="tablist" className="flex-row gap-[24px] border-b-hairline border-foreground/[0.12] px-margin">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) tick();
              onChange(o.value);
            }}
            className="min-h-[44px] min-w-[44px] justify-center active:opacity-60"
          >
            <Text className={cn("text-[15px] leading-[20px]", on ? "font-bold text-primary" : "text-muted-foreground")}>{o.label}</Text>
            <View className={cn("absolute bottom-0 left-0 right-0 h-[2px] rounded-full", on ? "bg-primary" : "bg-transparent")} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Filter tabs as pills with a live count: the chosen one is filled ink navy. */
export function PillTabs<T extends string>({ options, value, onChange }: { options: { label: string; value: T; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View accessibilityRole="tablist" className="flex-row gap-stack px-margin">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.count ? `${o.label} ${o.count}` : o.label}
            onPress={() => {
              if (!on) tick();
              onChange(o.value);
            }}
            className={cn("min-h-[44px] min-w-[44px] flex-row items-center justify-center gap-[6px] rounded-full border-hairline px-[18px] active:opacity-70", on ? "border-primary bg-primary" : "border-foreground/[0.14] bg-card")}
          >
            <Text className={cn("text-[15px] leading-[20px]", on ? "font-bold text-primary-foreground" : "font-semibold text-foreground")}>{o.label}</Text>
            {o.count ? <Text className={cn("text-[15px] leading-[20px]", on ? "font-bold text-primary-foreground" : "text-muted-foreground")}>{o.count}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The screen's one create action: an ink navy circle above the tab bar. */
export function Fab({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useThemeColors();
  useToastClearance(56 + space.inset);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="absolute items-center justify-center rounded-full bg-primary active:opacity-80"
      style={{ right: space.margin, bottom: space.inset, width: 56, height: 56, boxShadow: "0 6px 16px rgba(22,32,64,0.28)" }}
    >
      <Icon name="plus" size={28} color={c.primaryForeground} />
    </Pressable>
  );
}

/** One soft white card in a list, kept inside the readable column with the page's side margins. */
export function Tile({ children, className }: { children: ReactNode; className?: string }) {
  const depth = useDepth();
  return (
    <View style={readable} className="px-inset">
      <View className={cn("rounded-card bg-card", className)} style={depth}>
        {children}
      </View>
    </View>
  );
}

/** A soft white card that groups a few rows. */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  const depth = useDepth();
  return (
    <View className={cn("mx-inset overflow-hidden rounded-card bg-card", className)} style={depth}>
      {children}
    </View>
  );
}

/**
 * How screens change data. `change` is for the person's own action and offers an Undo of that action alone;
 * `record` is for an answer given to someone else, which stays on the record with no Undo.
 */
export function useChange() {
  const toast = useToast();
  return {
    change(message: string, fn: (s: State) => State): boolean {
      tick();
      const { undo, changed } = act(fn);
      if (changed) toast.show({ message, action: { label: "Undo", onPress: undo } });
      return changed;
    },
    record(message: string, fn: (s: State) => State): boolean {
      tick();
      const { changed } = act(fn);
      if (changed) toast.show({ message });
      return changed;
    },
  };
}
