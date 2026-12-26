import { useRef } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { UnsavedChangesGuard } from "@/hooks/use-unsaved-changes";

type UnsavedChangesDialogProps = {
  guard: UnsavedChangesGuard;
  scope: string;
  title?: string;
  description?: string;
};

export function UnsavedChangesDialog({
  guard,
  scope,
  title = "放弃未保存的修改？",
  description = "尚未保存的内容将丢失。保留编辑可继续填写。",
}: UnsavedChangesDialogProps) {
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog open={guard.open} onOpenChange={guard.onOpenChange}>
      <AlertDialogContent
        {...{ [`data-${scope}-unsaved-dialog`]: "" }}
        className="w-[calc(100%_-_2rem)] max-w-sm gap-5 rounded-xl p-5"
        onOpenAutoFocus={(interaction) => {
          interaction.preventDefault();
          keepEditingRef.current?.focus();
        }}
        onCloseAutoFocus={(interaction) => {
          interaction.preventDefault();
          guard.restoreFocus();
        }}
      >
        <AlertDialogHeader className="space-y-2 text-left">
          <AlertDialogTitle className="text-base">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-left leading-6">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="grid grid-cols-2 gap-2 sm:space-x-0">
          <AlertDialogCancel
            ref={keepEditingRef}
            {...{ [`data-${scope}-unsaved-continue`]: "" }}
            className="mt-0 w-full"
          >
            保留编辑
          </AlertDialogCancel>
          <AlertDialogAction
            {...{ [`data-${scope}-unsaved-discard`]: "" }}
            className="w-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={(interaction) => {
              if (!guard.confirmDiscard()) interaction.preventDefault();
            }}
          >
            放弃修改
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
