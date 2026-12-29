import type { Offer, User } from "./types";

// Pictures bundled with the app for the example household. Nothing is fetched from anywhere.
const PORTRAITS: Record<string, { name: string; source: number }> = {
  "u-asha": { name: "Rowan", source: require("../../assets/portrait-rowan.jpg") },
  "u-bea": { name: "Aisha", source: require("../../assets/portrait-aisha.jpg") },
  "u-kofi": { name: "Amin", source: require("../../assets/portrait-amin.jpg") },
  "u-tomas": { name: "Tom", source: require("../../assets/portrait-tom.jpg") },
};

/** The portrait of an example member; anyone else, and anyone who has edited their profile, is shown by their initials. */
export function portraitOf(user: User): number | undefined {
  if (user.avatar === "initials") return undefined;
  const p = PORTRAITS[user.id];
  return p && user.name.startsWith(p.name) ? p.source : undefined;
}

const OFFER_PHOTOS = [require("../../assets/offer-towels.jpg"), require("../../assets/offer-shelf.jpg")] as const;
const CHOSEN: Record<string, number> = { "o-1": 0, "o-2": 1 };

/** The picture on an offer's card: the same one every time for the same offer. */
export function offerPhoto(o: Pick<Offer, "id">): number {
  let n = CHOSEN[o.id];
  if (n === undefined) {
    n = 0;
    for (const ch of o.id) n = (n * 31 + ch.charCodeAt(0)) % 997;
  }
  return OFFER_PHOTOS[n % OFFER_PHOTOS.length];
}

export const plantPicture: number = require("../../assets/plant.png");
export const housePicture: number = require("../../assets/house.jpg");
