import { useRef, useState } from "react";

type UnsavedChangesOptions = {
  isDirty: boolean;
  isPending: boolean | (() => boolean);
  onClose: () => void;
  focusScopeSelector?: string;
  getFallbackFocus?: () => HTMLElement | null;
};

export type UnsavedChangesGuard = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requestClose: () => void;
  requestAction: (action: () => void) => void;
  confirmDiscard: () => boolean;
  restoreFocus: () => void;
};

export function useUnsavedChanges({
  isDirty,
  isPending,
  onClose,
  focusScopeSelector,
  getFallbackFocus,
}: UnsavedChangesOptions): UnsavedChangesGuard {
  const [open, setOpen] = useState(false);
  const pendingAction = useRef<(() => void) | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const isWriting = () => (typeof isPending === "function" ? isPending() : isPending);

  function requestAction(action: () => void) {
    if (isWriting() || pendingAction.current) return;
    if (!isDirty) {
      action();
      return;
    }
    const focused = document.activeElement;
    returnFocus.current =
      focused instanceof HTMLElement && (!focusScopeSelector || focused.closest(focusScopeSelector))
        ? focused
        : (getFallbackFocus?.() ?? null);
    pendingAction.current = action;
    setOpen(true);
  }

  function onOpenChange(nextOpen: boolean) {
    if (nextOpen) return;
    pendingAction.current = null;
    setOpen(false);
  }

  function confirmDiscard() {
    if (isWriting() || !pendingAction.current) return false;
    const action = pendingAction.current;
    pendingAction.current = null;
    setOpen(false);
    action();
    return true;
  }

  function restoreFocus() {
    const previous = returnFocus.current;
    if (previous?.isConnected) previous.focus();
    else getFallbackFocus?.()?.focus();
  }

  return {
    open,
    onOpenChange,
    requestClose: () => requestAction(onClose),
    requestAction,
    confirmDiscard,
    restoreFocus,
  };
}
