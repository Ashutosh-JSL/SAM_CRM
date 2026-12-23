import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/app/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-b from-[#254773] to-[#193252] text-primary-foreground font-semibold hover:from-[#1f3d63] hover:to-[#13263f] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_1px_2px_rgba(15,23,42,0.12)]",
        destructive:
          "bg-gradient-to-b from-red-600 to-red-700 text-destructive-foreground hover:from-red-500 hover:to-red-600 shadow-xs",
        outline:
          "border border-slate-200 bg-gradient-to-b from-white to-[#f8fafc] text-slate-800 hover:from-slate-50 hover:to-slate-100 hover:border-slate-300 hover:text-slate-900 shadow-2xs",
        secondary:
          "bg-gradient-to-b from-slate-100 to-slate-200/80 text-slate-800 hover:from-slate-200/80 hover:to-slate-200 shadow-2xs",
        ghost: "text-slate-700 hover:bg-slate-100 hover:text-slate-900",
        link: "text-[#1e3a5f] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      title,
      ...props
    },
    ref
  ) => {
    const Comp = asChild ? Slot : "button"

    // 🔥 Detect manual background override
    const hasCustomBg =
      className?.includes("bg-") ||
      className?.includes("from-") ||
      className?.includes("to-")

    // ✅ Merge classes correctly
    const mergedClassName = cn(
      buttonVariants({ variant, size }),
      hasCustomBg && "bg-none shadow-none", // remove gradient if custom bg
      className
    )

    // ✅ Base button (no native tooltip)
    const button = (
      <Comp
        ref={ref}
        className={mergedClassName}
        {...props}
        title={undefined}
      />
    )

    // ✅ Form-style early return
    if (!title) return button

    // ✅ Tooltip wrapper (minimal + safe)
    return (
      <TooltipPrimitive.Provider delayDuration={150}>
        <TooltipPrimitive.Root>
          <TooltipPrimitive.Trigger asChild>
            {button}
          </TooltipPrimitive.Trigger>

          <TooltipPrimitive.Content
            side="top"
            className="
              z-50 px-2.5 py-1.5 text-xs font-medium rounded-md
              bg-popover text-popover-foreground border border-border
              shadow-md backdrop-blur-sm
              animate-in fade-in zoom-in-95
            "
          >
            {title}
            <TooltipPrimitive.Arrow className="fill-popover" />
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Root>
      </TooltipPrimitive.Provider>
    )
  }
)

Button.displayName = "Button"

export { Button, buttonVariants }