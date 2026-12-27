// Gesture handler must load before navigation modules (Expo Router requirement).
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../global.css";
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold, useFonts } from "@expo-google-fonts/figtree";
import Constants from "expo-constants";
import { Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { colorScheme } from "nativewind";
import { useEffect, useLayoutEffect } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { LovablePreviewErrorReporter } from "../components/lovable-preview-error-reporter";
import { isEmbeddedWeb, LovablePreviewSafeArea } from "../components/lovable-preview-safe-area";
import { LovablePreviewTextSelection } from "../components/lovable-preview-text-selection";
import { LovableSimulatorGuard } from "../components/lovable-simulator-guard";
import { platformStackOptions } from "../components/native/stackOptions";
import { ConfirmHost } from "../components/hb/Confirm";
import { Recovery } from "../components/hb/Recovery";
import { StackHeader } from "../components/hb/ui";
import { onStaleUndo } from "../lib/homebase/store";
import { OSBridge } from "../components/os/OSBridge";
import { ExpandHost } from "../components/ui/ExpandCard";
import { ReduceMotionSync, useEntranceReady } from "../lib/motion";
import { display, navigationThemes, useAppColorScheme, useThemeColors } from "../lib/theme";
import { ToastHost, useToast } from "../components/ui/Toast";

// Only Quick view has a document; the phone's type check has no DOM types.
declare const document: {
  documentElement: { classList: { toggle(token: string, force?: boolean): void } };
};

const userInterfaceStyle = Constants.expoConfig?.userInterfaceStyle ?? "light";

// A screen opened directly by a reload gets the home screen under it, so back works.
// Resolved from existing routes: an anchor naming a missing route throws on launch.
const homeRoutes =
  __DEV__ && isEmbeddedWeb
    ? require.context("./", true, /^\.\/(?:(?:\([^/]+\)\/)?index|\([^/]+\)\/_layout)\.[jt]sx?$/)
    : null;

/** Returns the route name of the app's home screen, or undefined when there is no single one. */
function findHomeRoute(routeFiles: string[]): string | undefined {
  const groups = routeFiles
    .filter((file) => /\/index\.[jt]sx?$/.test(file))
    .map((file) => /^\.\/(\([^/]+\))\//.exec(file)?.[1]);
  if (groups.includes(undefined)) return "index";
  if (groups.length !== 1) return undefined;
  // A group without its own _layout names its home route "(group)/index".
  const group = groups[0];
  // Expo Router splits an array group such as "(home,search)" into routes named per member.
  if (group?.includes(",")) return undefined;
  return routeFiles.some((file) => file.startsWith(`./${group}/_layout.`)) ? group : `${group}/index`;
}

export const unstable_settings = {
  get anchor() {
    return homeRoutes ? findHomeRoute(homeRoutes.keys()) : undefined;
  },
};

const addTitles: Record<string, string> = {
  duty: "New responsibility",
  offer: "New offer",
  promise: "New promise",
  thanks: "Say thanks",
  clause: "Propose a change",
  join: "Join a household",
  household: "Start a household",
  rename: "Household name",
  terms: "Change the terms",
  availability: "Your availability",
  move: "Move to another day",
  handover: "Ask someone to take it",
  newday: "Ask for a new day",
};

/** Says so when an Undo is pressed after something else has changed: that Undo no longer applies, and nothing is touched. */
function StaleUndo() {
  const toast = useToast();
  useEffect(() => {
    onStaleUndo(() => toast.show({ message: "That can't be undone now: something else has changed since." }));
    return () => onStaleUndo(() => {});
  }, [toast]);
  return null;
}

export default function RootLayout() {
  const scheme = useAppColorScheme();
  const entranceReady = useEntranceReady();
  const colors = useThemeColors();
  const [fontsLoaded, fontsFailed] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold });

  useLayoutEffect(() => {
    // Native applies app.json's userInterfaceStyle itself; on web nothing reads it, so seed NativeWind's store.
    if (Platform.OS !== "web") return;
    colorScheme.set(userInterfaceStyle === "automatic" ? "system" : userInterfaceStyle);
  }, []);

  useLayoutEffect(() => {
    // NativeWind's web store follows the OS while unpinned but only toggles <html>'s `dark` class from set().
    if (Platform.OS !== "web") return;
    document.documentElement.classList.toggle("dark", scheme === "dark");
  }, [scheme]);

  // A few milliseconds on Android and web, while storage answers which screens have had their entrance.
  if (!entranceReady || (!fontsLoaded && !fontsFailed)) return null;

  return (
    // Native gesture components need this root, and Expo Router does not provide it.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <LovablePreviewErrorReporter>
          <LovablePreviewSafeArea>
            <LovableSimulatorGuard>
              <ThemeProvider value={navigationThemes[scheme]}>
                <LovablePreviewTextSelection />
                <ReduceMotionSync />
                <OSBridge />
                <StatusBar style="auto" />
                <ExpandHost>
                  <Stack
                    screenOptions={{
                      headerShown: false,
                      ...platformStackOptions,
                      // The app's own header on every screen: back arrow, actions, large title under them.
                      header: (props) => <StackHeader {...props} />,
                      headerShadowVisible: false,
                      headerStyle: Platform.OS === "web" ? { backgroundColor: colors.background } : undefined,
                      headerTitleStyle: { fontFamily: display.bold, color: colors.foreground },
                      headerTintColor: colors.foreground,
                      contentStyle: { backgroundColor: colors.background },
                    }}
                  >
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="member/[id]" options={{ headerShown: true, title: "" }} />
                    <Stack.Screen name="admin" options={{ headerShown: true, title: "Household settings" }} />
                    <Stack.Screen name="offer/[id]" options={{ headerShown: true, title: "" }} />
                    <Stack.Screen name="task/[id]" options={{ headerShown: true, title: "" }} />
                    <Stack.Screen name="promise/[id]" options={{ headerShown: true, title: "" }} />
                    <Stack.Screen name="proposal/[id]" options={{ headerShown: true, title: "" }} />
                    <Stack.Screen name="versions" options={{ headerShown: true, title: "Agreement history" }} />
                    <Stack.Screen name="households" options={{ headerShown: true, title: "Your households" }} />
                    <Stack.Screen name="replies" options={{ headerShown: true, title: "Needs your reply" }} />
                    <Stack.Screen name="promises" options={{ headerShown: true, title: "Promises" }} />
                    <Stack.Screen name="clause/[id]" options={{ headerShown: true, title: "" }} />
                    <Stack.Screen name="proposals" options={{ headerShown: true, title: "Proposals" }} />
                    <Stack.Screen name="members" options={{ headerShown: true, title: "Members" }} />
                    <Stack.Screen name="availability" options={{ headerShown: true, title: "Availability" }} />
                    <Stack.Screen name="activity" options={{ headerShown: true, title: "Recent activity" }} />
                    <Stack.Screen name="appreciation" options={{ headerShown: true, title: "Appreciation" }} />
                    <Stack.Screen name="copies" options={{ headerShown: true, title: "Saved copies" }} />
                    <Stack.Screen
                      name="add"
                      options={({ route }) => ({
                        headerShown: true,
                        presentation: "formSheet",
                        sheetAllowedDetents: [0.9],
                        sheetGrabberVisible: true,
                        title: addTitles[(route.params as { kind?: string } | undefined)?.kind ?? ""] ?? "New",
                      })}
                    />
                  </Stack>
                </ExpandHost>
                <Recovery />
                <ConfirmHost />
                <StaleUndo />
                <ToastHost />
              </ThemeProvider>
            </LovableSimulatorGuard>
          </LovablePreviewSafeArea>
        </LovablePreviewErrorReporter>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
