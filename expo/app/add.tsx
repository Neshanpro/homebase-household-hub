import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/hb/ui";
import { DateField, Stepper } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { tick } from "@/lib/haptics";
import { firstName, houseLabel } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import { FENWICK } from "@/lib/homebase/seed";
import { act } from "@/lib/homebase/store";
import type { State } from "@/lib/homebase/types";
import { keyboardScrollProps } from "@/lib/motion";
import { cn } from "@/lib/utils";

type Kind = "duty" | "offer" | "promise" | "thanks" | "clause" | "join" | "household" | "rename";

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-inset text-[15px] font-semibold leading-[20px] text-foreground">{children}</Text>;
}

export default function Add() {
  const params = useLocalSearchParams<{ kind: Kind; to?: string; day?: string }>();
  const kind = params.kind;
  const { s, me, household, hid, today, members } = useHouse();
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const others = members.filter((m) => m.user.id !== me.id);
  const spend = household ? L.available(s, hid, me.id) : 0;

  const [text, setText] = useState(kind === "rename" && household ? household.name : "");
  const [more, setMore] = useState(kind === "rename" && household ? household.number : "");
  const [who, setWho] = useState<string>(params.to ?? (kind === "duty" ? me.id : (others[0]?.user.id ?? "")));
  const [date, setDate] = useState(() => L.keyToDate(params.day ?? (kind === "promise" ? L.shiftDay(today, 2) : today)));
  const [points, setPoints] = useState(kind === "offer" ? Math.min(20, Math.max(0, spend - (spend % 5))) : 10);
  const [error, setError] = useState("");

  const needsHouse = kind !== "join" && kind !== "household";
  if (needsHouse && !household) {
    return (
      <View className="flex-1 items-center justify-center bg-background p-margin">
        <Text className="text-center text-[15px] text-muted-foreground">Join or start a household first.</Text>
      </View>
    );
  }

  const done = (message: string, change: (x: State) => State, failed: string) => {
    const { changed } = act(change);
    if (!changed) {
      setError(failed);
      return;
    }
    tick();
    router.back();
    toast.show({ message });
  };

  const save = () => {
    const now = Date.now();
    setError("");
    switch (kind) {
      case "duty":
        return done("Added to the rota", (x) => L.addTask(x, me.id, { householdId: hid, title: text, assigneeId: who, day: L.dayKey(date), points }), "Give it a name first.");
      case "offer":
        if (points > spend) return setError(`You have ${spend} points to promise.`);
        return done("Offer is up", (x) => L.addOffer(x, me.id, hid, text, points, now), "Say what you need a hand with.");
      case "promise":
        return done("Promise made", (x) => L.addCommitment(x, me.id, hid, text, L.dayKey(date), now), "Say what you'll do.");
      case "thanks": {
        const to = s.users.find((u) => u.id === who);
        return done(`${to ? firstName(to.name) : "They"} got your thanks and ${L.THANKS_POINTS} points`, (x) => L.addThanks(x, me.id, who, hid, text, now), "Say what it's for.");
      }
      case "clause":
        return done("Added. Everyone signs the new version.", (x) => L.addClause(x, hid, me.id, text, more, now), "It needs a heading and what was agreed.");
      case "rename":
        return done("Changed", (x) => L.renameHousehold(x, hid, me.id, text, more), "It needs a name.");
      case "household":
        return done(`${text.trim()} started. You're its admin.`, (x) => L.createHousehold(x, me.id, text, more, now), "Give the household a name.");
      case "join": {
        const found = L.findHouseholdByCode(s, text);
        if (!found) return setError("No household uses that code.");
        if (L.activeMembership(s, me.id, found.id)) return setError("You already live there.");
        return done(`Welcome to ${houseLabel(found)}`, (x) => L.joinByCode(x, me.id, text, now), "No household uses that code.");
      }
    }
  };

  const people = kind === "duty" ? members : kind === "thanks" ? others : [];
  const exampleCode = s.households.find((h) => h.id === FENWICK)?.inviteCode;

  const copy: Record<Kind, { first: string; placeholder: string; button: string }> = {
    duty: { first: "What needs doing", placeholder: "Clean the windows", button: "Add to the rota" },
    offer: { first: "What do you need a hand with", placeholder: "Cover my bins on Thursday", button: "Put it up" },
    promise: { first: "What will you do", placeholder: "Fix the back gate latch", button: "Promise" },
    thanks: { first: "What for", placeholder: "For doing the big shop on your own", button: "Send thanks" },
    clause: { first: "Heading", placeholder: "Bikes", button: "Add and ask everyone to sign" },
    join: { first: "Invite code", placeholder: "ABCD-123", button: "Join" },
    household: { first: "Street or building", placeholder: "Larch Avenue", button: "Start household" },
    rename: { first: "Street or building", placeholder: "Calder Street", button: "Save" },
  };
  const t = copy[kind] ?? copy.promise;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        {...keyboardScrollProps}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: insets.bottom + 32 }}
      >
        {people.length > 0 ? (
          <>
            <Label>{kind === "duty" ? "Whose turn" : "Who"}</Label>
            <View className="flex-row flex-wrap gap-stack" accessibilityRole="radiogroup">
              {people.map(({ user }) => {
                const on = user.id === who;
                return (
                  <Pressable
                    key={user.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      tick();
                      setWho(user.id);
                    }}
                    className={cn("min-h-[44px] flex-row items-center gap-stack rounded-full py-[4px] pl-[4px] pr-[16px] active:opacity-70", on ? "bg-primary" : "bg-secondary")}
                  >
                    <Avatar user={user} size={36} />
                    <Text className={cn("text-[15px]", on ? "font-semibold text-primary-foreground" : "text-foreground")}>
                      {user.id === me.id ? "You" : firstName(user.name)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        <Label>{t.first}</Label>
        <Input
          autoFocus={kind !== "rename"}
          value={text}
          onChangeText={(v) => {
            setText(v);
            setError("");
          }}
          placeholder={t.placeholder}
          autoCapitalize={kind === "join" ? "characters" : "sentences"}
          autoCorrect={kind !== "join"}
          multiline={kind === "thanks"}
          className={cn("text-[17px]", kind === "thanks" && "min-h-[96px]")}
          style={kind === "thanks" ? { textAlignVertical: "top" } : undefined}
          returnKeyType={kind === "thanks" ? "default" : "done"}
        />

        {kind === "clause" ? (
          <>
            <Label>What was agreed</Label>
            <Input value={more} onChangeText={setMore} placeholder="Bikes live in the shed, not the hallway." multiline className="min-h-[96px] text-[17px]" style={{ textAlignVertical: "top" }} />
          </>
        ) : null}

        {kind === "household" || kind === "rename" ? (
          <>
            <Label>Number on the door</Label>
            <Input value={more} onChangeText={setMore} placeholder="22" maxLength={4} autoCapitalize="characters" className="text-[17px]" />
          </>
        ) : null}

        {kind === "duty" || kind === "promise" ? (
          <View className="mt-inset">
            <DateField label={kind === "duty" ? "Day" : "By"} value={date} onChange={setDate} />
          </View>
        ) : null}

        {kind === "duty" || kind === "offer" ? (
          <View className="mt-inset">
            <Stepper
              label="Points"
              detail={kind === "offer" ? `You have ${spend} to promise` : undefined}
              value={points}
              min={0}
              max={kind === "offer" ? Math.max(0, spend) : 50}
              step={5}
              onChange={setPoints}
            />
          </View>
        ) : null}

        {kind === "join" && exampleCode ? (
          <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">Example: {exampleCode} takes you back to Fenwick Road.</Text>
        ) : null}

        {error ? (
          <Text accessibilityLiveRegion="polite" className="mt-item text-[15px] leading-[20px] text-destructive">
            {error}
          </Text>
        ) : null}

        <Button className="mt-group min-h-[52px]" onPress={save}>
          {t.button}
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
