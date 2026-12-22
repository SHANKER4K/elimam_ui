// Hands a question typed elsewhere (the ⌘K palette) to the chat page, which
// sends it. Kept in memory, never in the URL: a link must not be able to spend
// the user's model credit.
const ASK_EVENT = "elimam:ask";
let pending: string | null = null;

export function askImam(text: string) {
  pending = text;
  window.dispatchEvent(new Event(ASK_EVENT));
}

export function takeQuestion(): string | null {
  const text = pending;
  pending = null;
  return text;
}

export function onQuestion(listener: () => void) {
  window.addEventListener(ASK_EVENT, listener);
  return () => window.removeEventListener(ASK_EVENT, listener);
}
