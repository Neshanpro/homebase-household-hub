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
    background: "#f7f4ef",
    foreground: "#211e1a",
    card: "#fffdfa",
    cardForeground: "#211e1a",
    primary: "#345847",
    primaryForeground: "#ffffff",
    secondary: "#ece7df",
    secondaryForeground: "#211e1a",
    muted: "#ece7df",
    mutedForeground: "#686056",
    destructive: "#a83226",
    destructiveForeground: "#ffffff",
    border: "#e2dcd2",
    input: "#ece7df",
    door: "#2c4e40",
    doorForeground: "#ffffff",
    doorMuted: "#c6d5cb",
    clay: "#964e30",
    tile: "#cd8a68",
    tileForeground: "#341c12",
  },
  dark: {
    background: "#181613",
    foreground: "#f0ece5",
    card: "#221f1b",
    cardForeground: "#f0ece5",
    primary: "#96c4aa",
    primaryForeground: "#101e17",
    secondary: "#2c2823",
    secondaryForeground: "#f0ece5",
    muted: "#2c2823",
    mutedForeground: "#a8a094",
    destructive: "#f2857c",
    destructiveForeground: "#2b0a07",
    border: "#342f29",
    input: "#2c2823",
    door: "#243e33",
    doorForeground: "#ffffff",
    doorMuted: "#b6c8bd",
    clay: "#e0a080",
    tile: "#cd8a68",
    tileForeground: "#341c12",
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
    : { borderWidth: hairline, borderColor: "rgba(33,30,26,0.06)", boxShadow: "0 1px 2px rgba(33,30,26,0.04), 0 8px 24px rgba(33,30,26,0.06)" };
}
