import { Tabs } from "expo-router/js-tabs";

import { FlatTabBar } from "@/components/hb/FlatTabBar";
import { Icon } from "@/components/hb/ui";
import { tabs } from "@/lib/tabs";
import { useThemeColors } from "@/lib/theme";

// Quick view's bottom navigation. The phone uses _layout.tsx.
export default function TabsLayout() {
  const c = useThemeColors();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.primary }} tabBar={(props) => <FlatTabBar {...props} />}>
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, size, focused }) => <Icon name={focused ? `${tab.icon}.fill` : tab.icon} color={String(color)} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
