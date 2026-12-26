import { router } from "expo-router";

import { useHouse } from "@/lib/homebase/hooks";
import * as L from "@/lib/homebase/logic";
import type { Task } from "@/lib/homebase/types";

import { type MenuAction, useChange } from "./ui";

export const openAdd = (kind: string, params: Record<string, string> = {}) => router.push({ pathname: "/add", params: { kind, ...params } });
export const openTask = (id: string) => router.push({ pathname: "/task/[id]", params: { id } });

/** What the overflow menu on a responsibility offers: always its history, and for your own unfinished one the ways to change it. */
export function useTaskActions(): (t: Task) => MenuAction[] {
  const { s, me, today } = useHouse();
  const { change } = useChange();
  return (t) => {
    const st = L.taskState(t, today);
    const actions: MenuAction[] = [{ label: "See its history", onPress: () => openTask(t.id) }];
    if (t.assigneeId !== me.id || (st !== "open" && st !== "notDone")) return actions;
    const asked = L.pendingHandover(s, t.id);
    actions.push({ label: "Move to another day", onPress: () => openAdd("move", { id: t.id }) });
    actions.push(
      asked
        ? { label: "Stop asking", onPress: () => change("It stays yours", (x) => L.cancelHandover(x, t.id, me.id, Date.now())) }
        : { label: "Ask someone to take it", onPress: () => openAdd("handover", { id: t.id }) },
    );
    if (!t.templateId && t.proposedBy === me.id) actions.push({ label: "Remove", destructive: true, onPress: () => change("Removed", (x) => L.withdrawTask(x, t.id, me.id)) });
    return actions;
  };
}
