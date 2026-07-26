import { BaseLayout } from "@client/components/layouts/BaseLayout";
import type { ReactNode } from "react";

type LayoutProps = {
  title?: string;
  children: ReactNode;
};
export function StatsLayout({ children, title }: LayoutProps) {
  return (
    <BaseLayout>
      <div className="mx-auto max-w-2xl px-2 py-4 md:py-8">
        {title ? (
          <h1
            className="text-brand-text font-display my-4 text-center text-2xl font-bold md:my-8 md:text-3xl"
            style={{ viewTransitionName: "page-title" }}
          >
            {title}
          </h1>
        ) : null}
        {children}
      </div>
    </BaseLayout>
  );
}
