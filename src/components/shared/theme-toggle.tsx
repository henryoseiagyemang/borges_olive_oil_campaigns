"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

/**
 * The label is theme-independent so server and client HTML match (the server
 * can't know the visitor's theme). The icons swap with a short rotate+fade
 * driven by the `.dark` class, so the change reads as one control turning.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const icon =
    "absolute size-4 transition-[transform,opacity] duration-300 ease-(--ease-out-strong) motion-reduce:transition-opacity";
  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label="Toggle colour theme"
      title="Toggle colour theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <span className="relative grid size-4 place-items-center">
        <Sun className={`${icon} scale-50 -rotate-90 opacity-0 dark:scale-100 dark:rotate-0 dark:opacity-100`} />
        <Moon className={`${icon} scale-100 rotate-0 opacity-100 dark:scale-50 dark:rotate-90 dark:opacity-0`} />
      </span>
    </Button>
  );
}
