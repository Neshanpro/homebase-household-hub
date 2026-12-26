import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
// `mutedForeground` is for secondary text at 15 pt and up; `label` is its deeper twin for 13 pt text.
// `coral` is a fill with `coralForeground` on it; `coralInk` is coral for marks and icons on the ground.
export const palette = {
  light: {
    background: "#f4f5f8",
    foreground: "#202638",
    card: "#ffffff",
    cardForeground: "#202638",
    primary: "#253b72",
    primaryForeground: "#ffffff",
    accent: "#506bdd",
    accentForeground: "#ffffff",
    secondary: "#e9ecf2",
    secondaryForeground: "#202638",
    muted: "#e9ecf2",
    mutedForeground: "#5f6b82",
    label: "#566178",
    destructive: "#b94c4c",
    destructiveForeground: "#ffffff",
    border: "#e4e8ef",
    input: "#ffffff",
    coral: "#f0a184",
    coralForeground: "#4a2416",
    coralInk: "#be603e",
    success: "#2f806a",
    warning: "#b5793e",
    peach: "#fdeee6",
    peachForeground: "#4a2416",
  },
  dark: {
    background: "#11141e",
    foreground: "#e8ebf3",
    card: "#1a1e2b",
    cardForeground: "#e8ebf3",
    primary: "#b0c1f6",
    primaryForeground: "#131f47",
    accent: "#8fa3f0",
    accentForeground: "#10183a",
    secondary: "#242939",
    secondaryForeground: "#e8ebf3",
    muted: "#242939",
    mutedForeground: "#97a3b8",
    label: "#a7b1c4",
    destructive: "#e58a8a",
    destructiveForeground: "#3a0e0e",
    border: "#2b3142",
    input: "#1a1e2b",
    coral: "#f0a184",
    coralForeground: "#4a2416",
    coralInk: "#f0a184",
    success: "#6cc2a8",
    warning: "#d9a268",
    peach: "#33241f",
    peachForeground: "#f6dfd4",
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

// One face for everything, Figtree: `font` for reading text by weight, `display` (the same face) for headings and numerals.
export const font = { regular: "Figtree_400Regular", medium: "Figtree_500Medium", semibold: "Figtree_600SemiBold", bold: "Figtree_700Bold", heavy: "Figtree_800ExtraBold" } as const;
export const display = { semibold: font.semibold, bold: font.bold, heavy: font.heavy } as const;

/** A soft card: a hairline of the ink and, in light, a very soft shadow under it. */
export function useDepth() {
  const dark = useAppColorScheme() === "dark";
  return { borderWidth: hairline, borderColor: dark ? "rgba(255,255,255,0.10)" : "rgba(32,38,56,0.08)", boxShadow: dark ? undefined : "0 1px 3px rgba(22,32,64,0.06)" };
}
