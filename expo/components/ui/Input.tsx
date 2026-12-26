import type { Ref } from "react";
import { TextInput, type TextInputInstance, type TextInputProps } from "react-native";

import { font } from "@/lib/theme";
import { cn } from "@/lib/utils";

interface InputProps extends TextInputProps {
  className?: string;
  ref?: Ref<TextInputInstance>;
}

export function Input({ className, ref, style, ...props }: InputProps) {
  return (
    <TextInput
      ref={ref}
      className={cn(
        "min-h-[48px] rounded-control border-hairline border-foreground/20 bg-input px-[14px] py-[12px] text-base text-foreground placeholder:text-muted-foreground",
        className,
      )}
      style={[{ fontFamily: font.regular }, style]}
      {...props}
    />
  );
}
