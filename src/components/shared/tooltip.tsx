import {
  Tooltip as TooltipRoot,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";

export type TooltipProps = {
  text: ReactNode;
} & ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>;

// Balão amarelo com seta (padrão EXP): fundo #FFF6C2, borda #E5CF73, texto preto.
// A seta acompanha o lado (data-side) e pode ser deslocada com --tooltip-arrow-x.
const balloonClassName = cn(
  "relative overflow-visible rounded-md border border-[#E5CF73] bg-[#FFF6C2] px-3 py-1.5 text-xs text-black shadow-md",
  "before:absolute before:border-solid before:border-transparent before:content-['']",
  "after:absolute after:border-solid after:border-transparent after:content-['']",
  "before:border-[7px] after:border-[6px]",

  "data-[side=top]:before:left-[var(--tooltip-arrow-x,50%)] data-[side=top]:before:top-full data-[side=top]:before:-translate-x-1/2 data-[side=top]:before:border-t-[#E5CF73]",
  "data-[side=top]:after:left-[var(--tooltip-arrow-x,50%)] data-[side=top]:after:top-full data-[side=top]:after:-translate-x-1/2 data-[side=top]:after:-mt-px data-[side=top]:after:border-t-[#FFF6C2]",

  "data-[side=bottom]:before:bottom-full data-[side=bottom]:before:left-[var(--tooltip-arrow-x,50%)] data-[side=bottom]:before:-translate-x-1/2 data-[side=bottom]:before:border-b-[#E5CF73]",
  "data-[side=bottom]:after:bottom-full data-[side=bottom]:after:left-[var(--tooltip-arrow-x,50%)] data-[side=bottom]:after:-translate-x-1/2 data-[side=bottom]:after:-mb-px data-[side=bottom]:after:border-b-[#FFF6C2]",

  "data-[side=right]:before:right-full data-[side=right]:before:top-1/2 data-[side=right]:before:-translate-y-1/2 data-[side=right]:before:border-r-[#E5CF73]",
  "data-[side=right]:after:right-full data-[side=right]:after:top-1/2 data-[side=right]:after:-translate-y-1/2 data-[side=right]:after:-mr-px data-[side=right]:after:border-r-[#FFF6C2]",

  "data-[side=left]:before:left-full data-[side=left]:before:top-1/2 data-[side=left]:before:-translate-y-1/2 data-[side=left]:before:border-l-[#E5CF73]",
  "data-[side=left]:after:left-full data-[side=left]:after:top-1/2 data-[side=left]:after:-translate-y-1/2 data-[side=left]:after:-ml-px data-[side=left]:after:border-l-[#FFF6C2]",
);

export function Tooltip({
  children,
  text,
  className,
  sideOffset = 9,
  ...rest
}: TooltipProps) {
  return (
    <TooltipProvider>
      <TooltipRoot>
        <TooltipTrigger asChild>{children}</TooltipTrigger>

        {text && (
          <TooltipContent
            sideOffset={sideOffset}
            className={cn(balloonClassName, className)}
            {...rest}
          >
            {text}
          </TooltipContent>
        )}
      </TooltipRoot>
    </TooltipProvider>
  );
}
