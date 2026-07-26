import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cnfast";
import type * as React from "react";

const buttonVariants = cva(
  "cursor-pointer inline-flex items-center justify-center whitespace-nowrap rounded-base text-sm font-base ring-offset-surface transition-all gap-2 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-info focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "text-main-foreground bg-main border-[length:var(--edge-width)] border-border shadow-shadow hover:bg-brand-press active:bg-brand-press hover:translate-x-boxShadowX hover:translate-y-boxShadowY loud:hover:shadow-none",
        noShadow:
          "text-main-foreground bg-main border-[length:var(--edge-width)] border-border hover:bg-brand-press active:bg-brand-press",
        neutral:
          "bg-surface-2 text-foreground border-[length:var(--edge-width)] border-border shadow-shadow hover:translate-x-boxShadowX hover:translate-y-boxShadowY loud:hover:shadow-none",
        reverse:
          "text-main-foreground bg-main border-[length:var(--edge-width)] border-border hover:bg-brand-press active:bg-brand-press hover:translate-x-reverseBoxShadowX hover:translate-y-reverseBoxShadowY loud:hover:shadow-shadow",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 px-3",
        lg: "h-11 px-8",
        icon: "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
