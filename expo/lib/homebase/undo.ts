/**
 * Applies a change and hands back an Undo that reverses that change only. The Undo works while the data is still
 * exactly as this change left it; once anything else has changed, it does nothing and says so, so a later change
 * is never wiped by undoing an earlier one.
 */
export function applyWithUndo<S>(read: () => S, write: (next: S) => void, change: (s: S) => S): { changed: boolean; undo: () => boolean } {
  const before = read();
  const after = change(before);
  if (after !== before) write(after);
  return {
    changed: after !== before,
    undo: () => {
      if (after === before || read() !== after) return false;
      write(before);
      return true;
    },
  };
}
