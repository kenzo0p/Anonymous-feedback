import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiErrorMessage } from "@/lib/apiError";

export function Loading() {
  return (
    <div role="status" className="py-16">
      <Loader2 aria-hidden className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function LoadError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <div className="py-16 text-center text-sm">
      <p role="alert" className="text-muted-foreground">
        {apiErrorMessage(error)}
      </p>
      <Button variant="outline" className="mt-4" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
