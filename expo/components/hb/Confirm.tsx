import { useEffect, useState } from "react";
import { Modal, View } from "react-native";

import { Button } from "@/components/ui/Button";

import { Text } from "./Text";

export interface Ask {
  title: string;
  /** Who and what is affected, and whether it can be put back. */
  body: string;
  confirm: string;
  cancel?: string;
  destructive?: boolean;
}

let present: ((ask: Ask, answer: (ok: boolean) => void) => void) | null = null;

/** Asks before a rare action that cannot simply be undone. Resolves true only when the person confirms. */
export function confirm(ask: Ask): Promise<boolean> {
  return new Promise((resolve) => (present ? present(ask, resolve) : resolve(false)));
}

/** Mounted once, at the root: draws the question `confirm` asks. */
export function ConfirmHost() {
  const [open, setOpen] = useState<{ ask: Ask; answer: (ok: boolean) => void } | null>(null);
  useEffect(() => {
    present = (ask, answer) => setOpen({ ask, answer });
    return () => {
      present = null;
    };
  }, []);
  const close = (ok: boolean) => {
    open?.answer(ok);
    setOpen(null);
  };
  return (
    <Modal transparent visible={Boolean(open)} animationType="fade" onRequestClose={() => close(false)}>
      <View className="flex-1 items-center justify-center bg-black/50 px-margin">
        {open ? (
          <View accessibilityRole="alert" accessibilityViewIsModal className="w-full max-w-[420px] gap-item rounded-card bg-card p-inset">
            <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-foreground">
              {open.ask.title}
            </Text>
            <Text className="text-[15px] leading-[21px] text-foreground">{open.ask.body}</Text>
            <View className="flex-row gap-stack pt-stack">
              <Button variant="quiet" className="flex-1" onPress={() => close(false)}>
                {open.ask.cancel ?? "Cancel"}
              </Button>
              <Button variant={open.ask.destructive ? "danger" : "default"} className="flex-1" onPress={() => close(true)}>
                {open.ask.confirm}
              </Button>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
