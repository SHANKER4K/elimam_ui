import { CircleAlert, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** An error with its retry button below, as used in chat, search, themes and notes. */
export function ErrorCard({
  message,
  action,
  onAction,
  className,
}: {
  message: string;
  action: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn("flex flex-col items-start gap-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm", className)}
    >
      <p className="flex items-start gap-2 text-destructive">
        <CircleAlert className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0 wrap-anywhere">{message}</span>
      </p>
      {onAction && (
        <Button type="button" variant="outline" size="sm" className="bg-background" onClick={onAction}>
          <RotateCw data-icon="inline-start" />
          {action}
        </Button>
      )}
    </div>
  );
}
