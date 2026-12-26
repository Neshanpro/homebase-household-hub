import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/hb/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar, Choice } from "@/components/hb/ui";
import { DateField, Stepper, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { tick } from "@/lib/haptics";
import { availabilityLabel, firstName, houseLabel, repeatLabel, shortDay, weekdayName, weekdayShort } from "@/lib/homebase/format";
import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import { FENWICK } from "@/lib/homebase/seed";
import { act } from "@/lib/homebase/store";
import type { Availability, Repeat, State } from "@/lib/homebase/types";
import { keyboardScrollProps } from "@/lib/motion";
import { cn } from "@/lib/utils";

type Kind = "duty" | "offer" | "promise" | "thanks" | "clause" | "join" | "household" | "rename" | "terms" | "availability" | "move" | "handover" | "newday";
type Rhythm = "once" | "daily" | "weekly" | "weekdays" | "interval";
type Level = Availability | "unset";

const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];
const LEVELS: { label: string; value: Availability }[] = [
  { label: "Limited", value: "limited" },
  { label: "Usual", value: "usual" },
  { label: "More", value: "more" },
];

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-inset text-[15px] font-semibold leading-[20px] text-foreground">{children}</Text>;
}
function Hint({ children }: { children: string }) {
  return <Text className="mt-stack text-[13px] leading-[18px] text-label">{children}</Text>;
}

export default function Add() {
  const params = useLocalSearchParams<{ kind: Kind; to?: string; day?: string; id?: string }>();
  const kind = params.kind;
  const { s, me, household, hid, today, members, membership } = useHouse();
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const others = members.filter((m) => m.user.id !== me.id);
  // What the form starts from: the thing being changed, where there is one.
  const offer = kind === "terms" ? s.offers.find((o) => o.id === params.id && o.householdId === hid) : undefined;
  const clause = kind === "clause" && params.id ? s.agreements.find((a) => a.householdId === hid)?.clauses.find((c) => c.id === params.id) : undefined;
  const task = kind === "move" || kind === "handover" ? s.tasks.find((t) => t.id === params.id && t.householdId === hid) : undefined;
  const promise = kind === "newday" ? s.commitments.find((c) => c.id === params.id && c.householdId === hid) : undefined;
  const rewardOnly = offer ? L.offerState(offer) === "rewardDue" : false;

  const [text, setText] = useState(kind === "rename" && household ? household.name : (offer?.title ?? clause?.title ?? ""));
  const [more, setMore] = useState(kind === "rename" && household ? household.number : (offer?.description ?? clause?.body ?? ""));
  const [reward, setReward] = useState(offer?.reward ?? "");
  const [hasDeadline, setHasDeadline] = useState(Boolean(offer?.deadline));
  const [who, setWho] = useState<string>(params.to ?? (kind === "duty" ? me.id : (others[0]?.user.id ?? "")));
  const [date, setDate] = useState(() =>
    L.keyToDate(
      offer?.deadline ?? task?.day ?? promise?.renegotiation?.due ?? (promise ? L.shiftDay(promise.due < today ? today : promise.due, 3) : undefined) ?? membership?.adjustment?.until ?? params.day ??
        (kind === "promise" || kind === "offer" ? L.shiftDay(today, 2) : kind === "availability" ? L.shiftDay(today, 7) : today),
    ),
  );
  const [rhythm, setRhythm] = useState<Rhythm>("once");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [every, setEvery] = useState(2);
  const [unit, setUnit] = useState<"day" | "week">("week");
  const [level, setLevel] = useState<Level>(membership?.availability ?? "unset");
  const [temporary, setTemporary] = useState(Boolean(membership?.adjustment && membership.adjustment.until >= today));
  const [tempLevel, setTempLevel] = useState<Availability>(membership?.adjustment?.level ?? "limited");
  const [error, setError] = useState("");

  const needsHouse = kind !== "join" && kind !== "household";
  if (needsHouse && !household) {
    return (
      <View className="flex-1 items-center justify-center bg-background p-margin">
        <Text className="text-center text-[15px] text-muted-foreground">Join or start a household first.</Text>
      </View>
    );
  }

  const whoUser = s.users.find((u) => u.id === who);
  const whoName = whoUser ? firstName(whoUser.name) : "them";
  const forMe = who === me.id;
  const day = L.dayKey(date);

  // The pattern the form describes, built in one place so the label, the dates shown and what is saved cannot differ.
  const repeat: Repeat | undefined =
    rhythm === "once" ? undefined : rhythm === "daily" ? { kind: "daily" } : rhythm === "weekly" ? { kind: "weekly" } : rhythm === "weekdays" ? { kind: "weekdays", weekdays } : { kind: "interval", every, unit };
  const startDay = rhythm === "weekdays" ? today : day;
  const upcoming: string[] = [];
  if (repeat && L.validRepeat(repeat)) {
    for (let d = startDay, i = 0; upcoming.length < 3 && i < 400; d = L.shiftDay(d, 1), i++) if (L.occursOn({ repeat, startDay }, d)) upcoming.push(d);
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
      case "duty": {
        if (!text.trim()) return setError("Give it a name first.");
        if (!repeat) {
          return done(forMe ? "Added to your responsibilities" : `Suggested to ${whoName}`, (x) => L.addTask(x, me.id, { householdId: hid, title: text, assigneeId: who, day }), "That couldn't be added.");
        }
        if (rhythm === "weekdays" && weekdays.length === 0) return setError("Choose at least one day of the week.");
        if (!L.validRepeat(repeat)) return setError("Choose a whole number of at least 1 for how often it repeats.");
        return done(
          forMe ? "Added. It repeats from here on." : `Proposed to ${whoName}`,
          (x) => L.addTemplate(x, me.id, { householdId: hid, title: text, assigneeId: who, repeat, startDay }, now),
          "That couldn't be added.",
        );
      }
      case "offer":
        return done("Offer is up", (x) => L.addOffer(x, me.id, hid, { title: text, description: more, reward, deadline: hasDeadline ? day : undefined }, now), "Say what you need a hand with.");
      case "terms":
        return done(
          "Asked. Nothing changes until they agree.",
          (x) => L.requestRenegotiation(x, params.id ?? "", me.id, { title: text, description: more, reward, deadline: hasDeadline ? day : undefined }, now),
          text.trim() ? "Change something first." : "The task needs a name.",
        );
      case "promise":
        return done("Promise made", (x) => L.addCommitment(x, me.id, hid, text, day, now), "Say what you'll do.");
      case "newday":
        return done(others.length ? "Asked. It moves when someone agrees." : "Moved", (x) => L.requestCommitmentChange(x, params.id ?? "", me.id, day, now), "Pick a different day.");
      case "move":
        return done("Moved", (x) => L.moveTask(x, params.id ?? "", me.id, day, now), "Pick a different day.");
      case "handover":
        return done(`Asked ${whoName}. It stays yours until they accept.`, (x) => L.requestHandover(x, params.id ?? "", me.id, who, now), "Choose who to ask.");
      case "thanks":
        return done(`${whoName} got your thanks`, (x) => L.addThanks(x, me.id, who, hid, text, now), "Say what it's for.");
      case "clause":
        return done(
          others.length ? "Proposed. It joins the agreement when everyone else approves." : "Added to the agreement",
          (x) => L.proposeClause(x, hid, me.id, { clauseId: clause?.id, title: text, body: more }, now),
          clause ? "Change the wording first." : "It needs a heading and the wording.",
        );
      case "availability": {
        const usual = level === "unset" ? undefined : level;
        const before = membership?.availability;
        const { changed: a } = act((x) => L.setAvailability(x, hid, me.id, usual));
        const { changed: b } = act((x) => L.setAdjustment(x, hid, me.id, temporary ? { level: tempLevel, until: day } : null, today));
        if (temporary && day < today) return setError("The last day can't be in the past.");
        if (!a && !b && before === usual) return router.back();
        tick();
        router.back();
        return toast.show({ message: "Availability updated" });
      }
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

  const people = kind === "duty" ? members : kind === "thanks" || kind === "handover" ? others : [];
  const exampleCode = s.households.find((h) => h.id === FENWICK)?.inviteCode;
  const otherParty = offer ? s.users.find((u) => u.id === (offer.fromId === me.id ? offer.takenBy : offer.fromId)) : undefined;
  const whoAvailability = kind === "duty" || kind === "handover" ? L.availabilityOf(members.find((m) => m.user.id === who)?.membership, today) : undefined;

  const copy: Record<Kind, { first?: string; placeholder?: string; button: string }> = {
    duty: { first: "What needs doing", placeholder: "Clean the windows", button: forMe ? (rhythm === "once" ? "Add" : "Add and repeat") : rhythm === "once" ? `Suggest to ${whoName}` : `Propose to ${whoName}` },
    offer: { first: "The task", placeholder: "Cover my bins on Thursday", button: "Put it up" },
    terms: { first: rewardOnly ? undefined : "The task", placeholder: "", button: `Ask ${otherParty ? firstName(otherParty.name) : "them"} to agree` },
    promise: { first: "What will you do", placeholder: "Fix the back gate latch", button: "Promise" },
    newday: { button: others.length ? "Ask for this day" : "Move it" },
    move: { button: "Move it" },
    handover: { button: `Ask ${whoName}` },
    thanks: { first: "What for", placeholder: "For doing the big shop on your own", button: "Send thanks" },
    clause: { first: "Heading", placeholder: "Bikes", button: others.length ? "Propose to the house" : "Add to the agreement" },
    availability: { button: "Save" },
    join: { first: "Invite code", placeholder: "ABCD-123", button: "Join" },
    household: { first: "Street or building", placeholder: "Larch Avenue", button: "Start household" },
    rename: { first: "Street or building", placeholder: "Calder Street", button: "Save" },
  };
  const t = copy[kind] ?? copy.promise;
  const typed = kind !== "rename" && kind !== "terms" && !clause;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView {...keyboardScrollProps} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: insets.bottom + 32 }}>
        {task ? <Text className="mt-inset font-display text-[22px] leading-[28px] text-foreground">{task.title}</Text> : null}
        {promise ? <Text className="mt-inset font-display text-[22px] leading-[28px] text-foreground">{promise.text}</Text> : null}
        {rewardOnly && offer ? <Text className="mt-inset font-display text-[22px] leading-[28px] text-foreground">{offer.title}</Text> : null}

        {people.length > 0 ? (
          <>
            <Label>{kind === "duty" ? "Who would do it" : kind === "handover" ? "Who to ask" : "Who"}</Label>
            <View className="flex-row flex-wrap gap-stack" accessibilityRole="radiogroup">
              {people.map(({ user }) => {
                const on = user.id === who;
                return (
                  <Pressable
                    key={user.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    aria-checked={on}
                    onPress={() => {
                      tick();
                      setWho(user.id);
                    }}
                    className={cn("min-h-[48px] flex-row items-center gap-stack rounded-control border-hairline py-[6px] pl-[6px] pr-[14px] active:opacity-70", on ? "border-primary bg-primary" : "border-foreground/20 bg-card")}
                  >
                    <Avatar user={user} size={32} />
                    <Text className={cn("text-[15px]", on ? "font-semibold text-primary-foreground" : "text-foreground")}>{user.id === me.id ? "You" : firstName(user.name)}</Text>
                  </Pressable>
                );
              })}
            </View>
            {whoAvailability?.level && !forMe ? (
              <Hint>{`${whoName}: ${availabilityLabel[whoAvailability.level].toLowerCase()}${whoAvailability.temporary ? " for now" : ""}.`}</Hint>
            ) : null}
          </>
        ) : null}

        {t.first ? (
          <>
            <Label>{t.first}</Label>
            <Input
              autoFocus={typed}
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
          </>
        ) : null}

        {kind === "clause" ? (
          <>
            <Label>The wording</Label>
            <Input value={more} onChangeText={setMore} placeholder="Bikes live in the shed, not the hallway." multiline className="min-h-[120px] text-[17px]" style={{ textAlignVertical: "top" }} />
            <Hint>
              {others.length
                ? `${clause ? "The current wording stays" : "Nothing is added"} until everyone else in the house approves. Then it becomes a new version, and the old one is kept.`
                : "You're the only one here, so it's added straight away."}
            </Hint>
          </>
        ) : null}

        {kind === "household" || kind === "rename" ? (
          <>
            <Label>Number on the door</Label>
            <Input value={more} onChangeText={setMore} placeholder="22" maxLength={4} autoCapitalize="characters" className="text-[17px]" />
          </>
        ) : null}

        {kind === "duty" ? (
          <>
            <Label>How often</Label>
            <Choice<Rhythm>
              label="How often"
              value={rhythm}
              onChange={(v) => {
                tick();
                setRhythm(v);
              }}
              options={[
                { label: "Once", value: "once" },
                { label: "Every day", value: "daily" },
                { label: "Every week", value: "weekly" },
                { label: "Chosen days", value: "weekdays" },
                { label: "Every few days or weeks", value: "interval" },
              ]}
            />
            {rhythm === "weekdays" ? (
              <View className="mt-item flex-row gap-inline" accessibilityLabel="Days of the week">
                {MONDAY_FIRST.map((d) => {
                  const on = weekdays.includes(d);
                  return (
                    <Pressable
                      key={d}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      aria-checked={on}
                      accessibilityLabel={weekdayShort(d)}
                      onPress={() => {
                        tick();
                        setError("");
                        setWeekdays(on ? weekdays.filter((x) => x !== d) : [...weekdays, d]);
                      }}
                      className={cn("min-h-[44px] flex-1 items-center justify-center rounded-control border-hairline active:opacity-70", on ? "border-primary bg-primary" : "border-foreground/20 bg-card")}
                    >
                      <Text className={cn("text-[13px]", on ? "font-semibold text-primary-foreground" : "text-foreground")}>{weekdayShort(d)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {rhythm === "interval" ? (
              <View className="mt-item gap-item">
                <Choice<"day" | "week">
                  label="Counted in"
                  value={unit}
                  onChange={(v) => {
                    tick();
                    setUnit(v);
                    setEvery(Math.min(every, v === "week" ? 12 : 30));
                  }}
                  options={[
                    { label: "Days", value: "day" },
                    { label: "Weeks", value: "week" },
                  ]}
                />
                <Stepper label="Every" value={every} min={2} max={unit === "week" ? 12 : 30} onChange={setEvery} format={(v) => `${v} ${unit}s`} />
              </View>
            ) : null}
            {rhythm !== "weekdays" ? (
              <View className="mt-item">
                <DateField label={rhythm === "once" ? "Day" : "Starting"} value={date} onChange={setDate} />
              </View>
            ) : null}
            {rhythm === "weekly" ? <Hint>{`It falls on ${weekdayName(day)}s.`}</Hint> : null}
            {repeat && upcoming.length ? <Hint>{`${repeatLabel(repeat, startDay)}. First on ${upcoming.map(shortDay).join(", then ")}.`}</Hint> : null}
            {forMe ? null : (
              <Hint>
                {rhythm === "once"
                  ? `${whoName} is asked first. It's theirs only if they accept.`
                  : `${whoName} is asked first. Nothing is scheduled unless they agree to take it on.`}
              </Hint>
            )}
          </>
        ) : null}

        {kind === "promise" || kind === "newday" || kind === "move" ? (
          <View className="mt-inset">
            <DateField label={kind === "promise" ? "By" : "New day"} value={date} onChange={setDate} />
            {kind === "newday" && others.length ? <Hint>The day changes once someone else in the house agrees.</Hint> : null}
          </View>
        ) : null}

        {kind === "handover" ? <Hint>It stays yours until they accept.</Hint> : null}

        {kind === "offer" || kind === "terms" ? (
          <>
            {rewardOnly ? null : (
              <>
                <Label>Details (optional)</Label>
                <Input value={more} onChangeText={setMore} placeholder="Anything they should know before saying yes" multiline className="min-h-[72px] text-[17px]" style={{ textAlignVertical: "top" }} />
              </>
            )}
            <Label>What you'll give in return (optional)</Label>
            <Input value={reward} onChangeText={setReward} placeholder="Dinner on me on Friday" className="text-[17px]" />
            {kind === "offer" ? <Hint>A treat, a gift, a favour, something to do together. Everyone sees it before they accept.</Hint> : null}
            {rewardOnly ? (
              <Hint>The task is done, so only what's given in return can still change.</Hint>
            ) : (
              <View className="mt-inset gap-stack">
                <Toggle label="Needed by a day" value={hasDeadline} onChange={setHasDeadline} />
                {hasDeadline ? <DateField label="By" value={date} onChange={setDate} /> : null}
              </View>
            )}
            {kind === "terms" ? <Hint>The agreed terms stay as they are unless you both agree to these.</Hint> : null}
          </>
        ) : null}

        {kind === "availability" ? (
          <>
            <Label>Most weeks</Label>
            <Choice<Level> label="Most weeks" value={level} onChange={setLevel} options={[...LEVELS, { label: "Not set", value: "unset" }]} />
            <View className="mt-group gap-item">
              <Toggle label="Different for now" detail="A temporary change that ends by itself" value={temporary} onChange={setTemporary} />
              {temporary ? (
                <>
                  <Choice<Availability> label="For now" value={tempLevel} onChange={setTempLevel} options={LEVELS} />
                  <DateField label="Until" value={date} onChange={setDate} />
                </>
              ) : null}
            </View>
            <Hint>The house sees only the level, to help share things out fairly. There's nothing to explain.</Hint>
          </>
        ) : null}

        {kind === "join" && exampleCode ? <Hint>{`Example: ${exampleCode} takes you back to Fenwick Road.`}</Hint> : null}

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
