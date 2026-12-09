import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "rounded-md bg-muted bg-[linear-gradient(100deg,transparent_30%,color-mix(in_oklch,var(--background)_55%,transparent)_50%,transparent_70%)] bg-size-[200%_100%] animate-[shimmer_1.6s_linear_infinite]",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
