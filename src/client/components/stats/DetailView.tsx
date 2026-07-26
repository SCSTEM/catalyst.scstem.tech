import { Button } from "@client/components/ui/primitives/button";
import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

type DetailViewProps = {
  icon: ReactNode;
  title: string;
  loading: boolean;
  error?: string;
  emptyMessage: string;
  isEmpty: boolean;
  children: ReactNode;
};

export function DetailView({
  icon,
  title,
  loading,
  error,
  emptyMessage,
  isEmpty,
  children,
}: DetailViewProps) {
  const router = useRouter();
  const canGoBack = useCanGoBack();

  return (
    <div>
      <div className="mb-6 flex items-center gap-4">
        {canGoBack ? (
          <Button
            variant="neutral"
            size="sm"
            onClick={() => {
              if (document.startViewTransition) {
                document.startViewTransition({
                  update: () => router.history.back(),
                  types: ["drill-up"],
                });
              } else {
                router.history.back();
              }
            }}
          >
            <ArrowLeft />
          </Button>
        ) : null}
        {icon}
        <h2 className="text-xl font-semibold">{title}</h2>
      </div>

      {loading ? (
        <p className="text-muted-foreground text-center">Loading...</p>
      ) : error ? (
        <p className="text-danger text-center">{error}</p>
      ) : isEmpty ? (
        <p className="text-muted-foreground text-center">{emptyMessage}</p>
      ) : null}

      {!loading && !isEmpty ? children : null}
    </div>
  );
}
