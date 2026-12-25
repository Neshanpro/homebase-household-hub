import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#f6f6f4",
    foreground: "#16201b",
    card: "#ffffff",
    cardForeground: "#16201b",
    primary: "#1f4d3a",
    primaryForeground: "#ffffff",
    secondary: "#e7e9e6",
    secondaryForeground: "#16201b",
    muted: "#e7e9e6",
    mutedForeground: "#57625c",
    destructive: "#b3261e",
    destructiveForeground: "#ffffff",
    border: "#dcdfdb",
    input: "#e7e9e6",
    door: "#1f4d3a",
    doorForeground: "#ffffff",
    doorMuted: "#bed6c9",
    clay: "#a44825",
    tile: "#db7c55",
    tileForeground: "#2b140b",
  },
  dark: {
    background: "#0e1512",
    foreground: "#edf2ee",
    card: "#18211d",
    cardForeground: "#edf2ee",
    primary: "#86cda9",
    primaryForeground: "#0b1a13",
    secondary: "#222c27",
    secondaryForeground: "#edf2ee",
    muted: "#222c27",
    mutedForeground: "#9ba7a0",
    destructive: "#f2857c",
    destructiveForeground: "#2b0a07",
    border: "#2a342f",
    input: "#222c27",
    door: "#1b3f31",
    doorForeground: "#ffffff",
    doorMuted: "#b0ccbe",
    clay: "#e89670",
    tile: "#db7c55",
    tileForeground: "#2b140b",
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};

// The display face (a house-number plate's sturdy round numerals); reading text stays the system face.
export const display = { semibold: "Gabarito_600SemiBold", bold: "Gabarito_700Bold", heavy: "Gabarito_800ExtraBold" } as const;

/** Depth for a surface that floats or holds the main thing: a faint ring and a low, close shadow of the ink. */
export function useDepth() {
  const dark = useAppColorScheme() === "dark";
  return dark
    ? { borderWidth: hairline, borderColor: "rgba(255,255,255,0.10)" }
    : { borderWidth: hairline, borderColor: "rgba(22,32,27,0.07)", boxShadow: "0 1px 2px rgba(22,32,27,0.05), 0 8px 20px rgba(22,32,27,0.07)" };
}
