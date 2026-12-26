// The app's places, defined once: the phone layout and the Quick view layout both map over this list.
// `icon` is the outline drawn in Quick view; the selected tab draws its filled twin (`icon` + ".fill").
export const tabs = [
  { name: "index", title: "Today", icon: "house", sf: { default: "house", selected: "house.fill" }, md: "home" },
  { name: "rota", title: "Rota", icon: "calendar", sf: { default: "calendar", selected: "calendar" }, md: "calendar_today" },
  { name: "offers", title: "Offers", icon: "tag", sf: { default: "tag", selected: "tag.fill" }, md: "sell" },
  { name: "agreement", title: "Agreement", icon: "doc.text", sf: { default: "doc.text", selected: "doc.text.fill" }, md: "description" },
  { name: "house", title: "Home", icon: "person.2", sf: { default: "person.2", selected: "person.2.fill" }, md: "group" },
] as const;
