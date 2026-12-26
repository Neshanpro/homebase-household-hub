import { Text as RNText, type TextProps } from "react-native";

import { font } from "@/lib/theme";

// Weight classes pick the matching Figtree file. They are taken off the class list so the phone does not also
// thicken an already-bold file.
const WEIGHTS: [RegExp, string][] = [
  [/(^|\s)(font-display-heavy|font-extrabold)(?=\s|$)/, font.heavy],
  [/(^|\s)(font-display|font-bold)(?=\s|$)/, font.bold],
  [/(^|\s)(font-display-semi|font-semibold)(?=\s|$)/, font.semibold],
  [/(^|\s)font-medium(?=\s|$)/, font.medium],
];
const STRIP = /(^|\s)font-(medium|semibold|bold|extrabold)(?=\s|$)/g;

/** The app's text: Figtree at the weight its classes ask for. A `fontFamily` in `style` still wins. */
export function Text({ className, style, ...props }: TextProps & { className?: string }) {
  const family = WEIGHTS.find(([test]) => className && test.test(className))?.[1] ?? font.regular;
  return <RNText className={className?.replace(STRIP, "$1")} style={[{ fontFamily: family }, style]} {...props} />;
}
