// The app's places, defined once: the phone layout and the Quick view layout both map over this list.
export const tabs = [
  { name: "index", title: "Today", sf: { default: "checklist", selected: "checklist" }, md: "today" },
  { name: "rota", title: "Rota", sf: { default: "calendar", selected: "calendar" }, md: "calendar_month" },
  { name: "offers", title: "Offers", sf: { default: "gift", selected: "gift.fill" }, md: "handshake" },
  { name: "agreement", title: "Agreement", sf: { default: "doc.text", selected: "doc.text.fill" }, md: "article" },
  { name: "house", title: "Home", sf: { default: "house", selected: "house.fill" }, md: "cottage" },
] as const;
