import { Pressable, type PressableProps } from "react-native";

import { cn } from "@/lib/utils";

import { Text } from "./Text";

interface ButtonProps extends PressableProps {
  // Use tinted for secondary actions, not outline.
  variant?: "default" | "tinted" | "ghost" | "quiet" | "danger";
  children: string;
}

const baseStyles = "min-h-[44px] items-center justify-center rounded-control px-[16px] py-[10px]";

// Tinted pressed state stops at 18% in dark mode: the label falls under 4.5:1 on a card beyond that.
const variantStyles = {
  default: "bg-primary active:bg-primary/90",
  tinted: "bg-accent/[0.12] active:bg-accent/20 dark:bg-accent/[0.16] dark:active:bg-accent/[0.22]",
  ghost: "active:bg-secondary",
  // A neutral second choice beside a primary action ("Not now").
  quiet: "bg-secondary active:bg-border",
  // The confirming answer to a question about something that cannot be put back.
  danger: "bg-destructive active:bg-destructive/90",
};

const textVariantStyles = {
  default: "font-semibold text-primary-foreground",
  tinted: "font-semibold text-primary",
  ghost: "font-semibold text-primary",
  quiet: "font-semibold text-foreground",
  danger: "font-semibold text-destructive-foreground",
};

export function Button({ variant = "default", children, className, disabled, ...props }: ButtonProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} className={cn(baseStyles, variantStyles[variant], disabled && "opacity-50", className)} {...props}>
      <Text className={textVariantStyles[variant]}>{children}</Text>
    </Pressable>
  );
}
