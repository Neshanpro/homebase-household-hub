import { NativeTabs } from "expo-router/native-tabs";

import { usePlatformTabsOptions } from "@/components/native";
import { tabs } from "@/lib/tabs";
import { font, useThemeColors } from "@/lib/theme";

// The phone's own bottom navigation. Quick view uses _layout.web.tsx.
export default function TabsLayout() {
  const options = usePlatformTabsOptions();
  const c = useThemeColors();
  return (
    <NativeTabs
      {...options}
      // Flat on the surface colour: the indicator takes the bar's own colour, so no pill shows behind the chosen place.
      backgroundColor={c.card}
      indicatorColor={c.card}
      tintColor={c.primary}
      iconColor={{ default: c.mutedForeground, selected: c.primary }}
      labelStyle={{ default: { color: c.mutedForeground, fontFamily: font.medium }, selected: { color: c.primary, fontFamily: font.bold } }}
      labelVisibilityMode="labeled"
    >
      {tabs.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          <NativeTabs.Trigger.Label>{tab.title}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
