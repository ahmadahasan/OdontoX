import type { KeyboardEvent } from "react";

export function submitChatTextareaOnEnter(
  event: KeyboardEvent<HTMLTextAreaElement>,
  canSubmit: boolean,
) {
  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
    return;
  }

  event.preventDefault();

  if (canSubmit) {
    event.currentTarget.form?.requestSubmit();
  }
}
