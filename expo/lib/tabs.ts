// The app's places, defined once: the phone layout and the Quick view layout both map over this list.
// `icon` is the outline drawn in Quick view; the selected tab draws its filled twin (`icon` + ".fill").
export const tabs = [
  { name: "index", title: "Today", icon: "checkmark.circle", sf: { default: "checkmark.circle", selected: "checkmark.circle.fill" }, md: "check_circle" },
  { name: "rota", title: "Rota", icon: "calendar", sf: { default: "calendar", selected: "calendar" }, md: "calendar_today" },
  { name: "offers", title: "Offers", icon: "gift", sf: { default: "gift", selected: "gift.fill" }, md: "redeem" },
  { name: "agreement", title: "Agreement", icon: "doc.text", sf: { default: "doc.text", selected: "doc.text.fill" }, md: "description" },
  { name: "house", title: "Home", icon: "house", sf: { default: "house", selected: "house.fill" }, md: "home" },
] as const;
