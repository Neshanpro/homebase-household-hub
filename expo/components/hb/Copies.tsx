import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { stamp } from "@/lib/homebase/format";
import type { Copy } from "@/lib/homebase/persist";
import { openCopy, savedCopies } from "@/lib/homebase/store";

import { confirm } from "./Confirm";
import { Text } from "./Text";

const WHY: Record<NonNullable<Copy["reason"]>, string> = {
  upgrade: "Made before an update changed how data is saved",
  unreadable: "Made of data the app couldn't open",
  reset: "Made before the demo was started again",
  switch: "Made before another copy was opened",
};

const describe = (c: Copy) => (c.kind === "backup" ? `${c.at ? stamp(c.at) : "Safety copy"}. ${WHY[c.reason ?? "upgrade"]}.` : c.kind === "older" ? "Saved by an earlier version of the app." : "A safety copy made by an earlier version of the app.");

/**
 * The other copies of saved data on this phone, each with a way to open it. Opening one first makes a checked
 * safety copy of what is in use, so nothing is ever lost by looking. Only copies that exist are listed.
 */
export function Copies({ onOpened }: { onOpened?: () => void }) {
  const [copies, setCopies] = useState<Copy[] | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => void savedCopies().then(setCopies), []);
  useEffect(load, [load]);

  if (!copies) return <Text className="text-[15px] leading-[21px] text-muted-foreground">Looking for saved copies…</Text>;
  if (copies.length === 0) return <Text className="text-[15px] leading-[21px] text-muted-foreground">There are no other saved copies on this phone.</Text>;

  const open = async (c: Copy) => {
    if (busy) return;
    const ok = await confirm({
      title: "Open this copy?",
      body: "What you see now is first saved as a safety copy and stays in this list, so you can come back to it. The copy you open is left where it is too.",
      confirm: "Open copy",
    });
    if (!ok) return;
    setBusy(true);
    setNote("");
    const r = await openCopy(c.id);
    setBusy(false);
    setNote(
      r === "done"
        ? "Opened. What was showing before is in this list as a safety copy."
        : r === "noCopy"
          ? "Nothing was changed: a safety copy of what is in use couldn't be made first."
          : r === "unreadable"
            ? "That copy can't be opened. It is still kept."
            : "The copy is showing, but couldn't be saved on this phone yet.",
    );
    load();
    if (r === "done") onOpened?.();
  };

  return (
    <View className="gap-item">
      {copies.map((c) => (
        <View key={c.id} className="gap-stack rounded-card bg-card p-inset">
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{c.households.length ? c.households.join(", ") : c.readable ? "No household in it" : "Can't be opened"}</Text>
          <Text className="text-[13px] leading-[18px] text-label">{describe(c)}</Text>
          {c.readable ? (
            <Button variant="tinted" disabled={busy} accessibilityLabel={`Open the copy: ${c.households.join(", ") || "no household"}. ${describe(c)}`} onPress={() => void open(c)}>
              Open this copy
            </Button>
          ) : (
            <Text className="text-[13px] leading-[18px] text-label">It is kept as it is, in case a later version can read it.</Text>
          )}
        </View>
      ))}
      {note ? (
        <Text accessibilityLiveRegion="polite" className="text-[15px] leading-[21px] text-foreground">
          {note}
        </Text>
      ) : null}
    </View>
  );
}
