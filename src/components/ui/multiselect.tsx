'use client';

import { CheckIcon, ChevronsUpDownIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react';
import { Badge } from '@/components/ui/badge';

type MultiSelectContextType = {
  open: boolean;
  setOpen: (open: boolean) => void;
  selectedValues: Set<string>;
  toggleValue: (value: string) => void;
  items: Map<string, ReactNode>;
  single: boolean;
  onItemAdded: (value: string, label: ReactNode) => void;
  onItemsAdded: (entries: Array<[string, ReactNode]>) => void;
  clearAll: () => void;
  setAll: (values: string[]) => void;
};
const MultiSelectContext = createContext<MultiSelectContextType | null>(null);

export function MultiSelect({
  children,
  values,
  defaultValues,
  onValuesChange,
  single = false,
  modal = true,
}: {
  children: ReactNode;
  values?: string[];
  defaultValues?: string[];
  onValuesChange?: (values: string[]) => void;
  single?: boolean;
  modal?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [internalValues, setInternalValues] = useState(new Set<string>(values ?? defaultValues));
  const selectedValues = useMemo(() => (values ? new Set(values) : internalValues), [values, internalValues]);
  const [items, setItems] = useState<Map<string, ReactNode>>(new Map());

  function toggleValue(value: string) {
    const getNewSet = (prev: Set<string>) => {
      if (single) {
        return prev.has(value) ? new Set<string>() : new Set<string>([value]);
      }
      const newSet = new Set(prev);
      if (newSet.has(value)) {
        newSet.delete(value);
      } else {
        newSet.add(value);
      }
      return newSet;
    };
    setInternalValues(getNewSet);
    onValuesChange?.(Array.from(getNewSet(selectedValues)));
    if (single) setOpen(false);
  }

  // Em lote: com "(Todos)" são milhares de itens, e um Map novo por item seria quadrático.
  const onItemsAdded = useCallback((entries: Array<[string, ReactNode]>) => {
    setItems((prev) => {
      const changed = entries.filter(([value, label]) => prev.get(value) !== label);
      if (changed.length === 0) return prev;
      const next = new Map(prev);
      for (const [value, label] of changed) next.set(value, label);
      return next;
    });
  }, []);

  const onItemAdded = useCallback(
    (value: string, label: ReactNode) => onItemsAdded([[value, label]]),
    [onItemsAdded],
  );

  const setAll = useCallback(
    (nextValues: string[]) => {
      setInternalValues(new Set(nextValues));
      onValuesChange?.(nextValues);
    },
    [onValuesChange],
  );

  const clearAll = useCallback(() => setAll([]), [setAll]);

  return (
    <MultiSelectContext.Provider
      value={{
        open,
        setOpen,
        selectedValues,
        single,
        toggleValue,
        items,
        onItemAdded,
        onItemsAdded,
        clearAll,
        setAll,
      }}
    >
      <Popover open={open} onOpenChange={setOpen} modal={modal}>
        {children}
      </Popover>
    </MultiSelectContext.Provider>
  );
}

export function MultiSelectTrigger({
  className,
  children,
  ...props
}: {
  className?: string;
  children?: ReactNode;
} & ComponentPropsWithoutRef<typeof Button>) {
  const { open, selectedValues, clearAll } = useMultiSelectContext();
  const hasSelection = selectedValues.size > 0;

  const handleClear = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!props.disabled) {
      clearAll();
    }
  };

  return (
    <PopoverTrigger asChild>
      <Button
        {...props}
        variant={props.variant ?? 'outline'}
        role={props.role ?? 'combobox'}
        aria-expanded={props['aria-expanded'] ?? open}
        className={cn(
          "border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:ring-destructive/40 [&_svg:not([class*='text-'])]:text-muted-foreground flex h-auto min-h-8 w-fit items-center justify-between gap-2 overflow-hidden rounded-md border bg-transparent px-3 py-1.5 text-sm whitespace-nowrap shadow-xs transition-all outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
          className,
        )}
      >
        {children}
        {hasSelection && !props.disabled ? (
          <XIcon
            className="hover:text-destructive size-4 shrink-0 cursor-pointer opacity-50 hover:opacity-100"
            style={{ pointerEvents: 'auto' }}
            onClick={handleClear}
          />
        ) : (
          <ChevronsUpDownIcon className="size-4 shrink-0 opacity-50" />
        )}
      </Button>
    </PopoverTrigger>
  );
}

// Limite de itens desenhados quando o excedente vira "+N". A medição custa caro por item:
// com milhares marcados ("(Todos)" menos um), desenhar todos trava a tela.
const maxRenderedItems = 50;

export function MultiSelectValue({
  placeholder,
  clickToRemove = true,
  className,
  overflowBehavior = 'wrap-when-open',
  ...props
}: {
  placeholder?: string;
  clickToRemove?: boolean;
  overflowBehavior?: 'wrap' | 'wrap-when-open' | 'cutoff';
} & Omit<ComponentPropsWithoutRef<'div'>, 'children'>) {
  const { selectedValues, toggleValue, items, open, single } = useMultiSelectContext();
  const [overflowAmount, setOverflowAmount] = useState(0);
  const valueRef = useRef<HTMLDivElement>(null);
  const overflowRef = useRef<HTMLDivElement>(null);

  const shouldWrap = overflowBehavior === 'wrap' || (overflowBehavior === 'wrap-when-open' && open);

  const registeredValues = Array.from(selectedValues).filter((value) => items.has(value));
  const renderedValues = shouldWrap ? registeredValues : registeredValues.slice(0, maxRenderedItems);
  const notRenderedAmount = registeredValues.length - renderedValues.length;
  const hiddenAmount = overflowAmount + notRenderedAmount;

  const checkOverflow = useCallback(() => {
    if (valueRef.current == null) return;

    const containerElement = valueRef.current;
    const overflowElement = overflowRef.current;
    const items = containerElement.querySelectorAll<HTMLElement>('[data-selected-item]');

    if (overflowElement != null) overflowElement.style.display = notRenderedAmount > 0 ? 'inline-flex' : 'none';
    items.forEach((child) => child.style.removeProperty('display'));

    if (shouldWrap) {
      setOverflowAmount(0);
      return;
    }

    // Só o primeiro item encolhe: os outros são escondidos (viram "+N") até ele caber
    // inteiro. Sozinho, o primeiro item trunca em vez de virar só "+1".
    const firstLabel = items[0]?.querySelector<HTMLElement>('span');
    const fits = () =>
      containerElement.scrollWidth <= containerElement.clientWidth &&
      (firstLabel == null || firstLabel.scrollWidth <= firstLabel.clientWidth);

    let amount = 0;
    for (let i = items.length - 1; i >= 1; i--) {
      if (fits()) break;

      const child = items[i]!;
      amount = items.length - i;
      child.style.display = 'none';
      if (overflowElement != null) overflowElement.style.display = 'inline-flex';
    }

    setOverflowAmount((current) => (current === amount ? current : amount));
  }, [shouldWrap, notRenderedAmount]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(checkOverflow);

    return () => window.cancelAnimationFrame(frame);
  }, [checkOverflow, items, selectedValues, overflowAmount]);

  const handleResize = useCallback(
    (node: HTMLDivElement) => {
      valueRef.current = node;

      const mutationObserver = new MutationObserver(checkOverflow);
      const observer = new ResizeObserver(debounce(checkOverflow, 100));

      mutationObserver.observe(node, {
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'style'],
      });
      observer.observe(node);

      return () => {
        observer.disconnect();
        mutationObserver.disconnect();
        valueRef.current = null;
      };
    },
    [checkOverflow],
  );

  if (selectedValues.size === 0 && placeholder) {
    return <span className="text-muted-foreground min-w-0 overflow-hidden text-[13px] font-normal">{placeholder}</span>;
  }

  if (single && selectedValues.size > 0) {
    return <span className="min-w-0 overflow-hidden text-[13px]">{items.get(Array.from(selectedValues)[0])}</span>;
  }

  return (
    <div
      {...props}
      ref={handleResize}
      className={cn('flex w-full gap-1.5 overflow-hidden', shouldWrap && 'h-full flex-wrap', className)}
    >
      {renderedValues.map((value) => (
        <Badge
          variant="outline"
          data-selected-item
          className="group flex shrink-0 items-center gap-1 px-1.5 text-[10px] first:min-w-0 first:shrink"
          key={value}
          onClick={
            clickToRemove
              ? (e) => {
                  e.stopPropagation();
                  toggleValue(value);
                }
              : undefined
          }
        >
          <span className="min-w-0 truncate">{items.get(value)}</span>
          {clickToRemove && <XIcon className="text-muted-foreground group-hover:text-destructive shrink-0" />}
        </Badge>
      ))}
      <Badge
        ref={overflowRef}
        style={{
          display: hiddenAmount > 0 && !shouldWrap ? 'inline-flex' : 'none',
        }}
        variant="outline"
      >
        +{hiddenAmount}
      </Badge>
    </div>
  );
}

export function MultiSelectContent({
  search = true,
  children,
  popoverClassName,
  ...props
}: {
  search?:
    | boolean
    | {
        placeholder?: string;
        emptyMessage?: string;
        value?: string;
        onValueChange?: (value: string) => void;
      };
  children: ReactNode;
  popoverClassName?: string;
} & Omit<ComponentPropsWithoutRef<typeof Command>, 'children'>) {
  const canSearch = typeof search === 'object' ? true : search;

  return (
    <>
      <div style={{ display: 'none' }}>
        <Command>
          <CommandList>{children}</CommandList>
        </Command>
      </div>
      <PopoverContent className={cn('min-w-(--radix-popover-trigger-width) p-0', popoverClassName)}>
        <Command {...props}>
          {canSearch ? (
            <CommandInput
              placeholder={typeof search === 'object' ? search.placeholder : undefined}
              value={typeof search === 'object' ? search.value : undefined}
              onValueChange={typeof search === 'object' ? search.onValueChange : undefined}
            />
          ) : (
            <button autoFocus className="sr-only" />
          )}
          <CommandList>
            {canSearch && <CommandEmpty>{typeof search === 'object' ? search.emptyMessage : undefined}</CommandEmpty>}
            {children}
          </CommandList>
        </Command>
      </PopoverContent>
    </>
  );
}

export function MultiSelectItem({
  value,
  children,
  badgeLabel,
  onSelect,
  ...props
}: {
  badgeLabel?: ReactNode;
  value: string;
} & Omit<ComponentPropsWithoutRef<typeof CommandItem>, 'value'>) {
  const { toggleValue, selectedValues, onItemAdded } = useMultiSelectContext();
  const isSelected = selectedValues.has(value);

  useEffect(() => {
    onItemAdded(value, badgeLabel ?? children);
  }, [value, children, onItemAdded, badgeLabel]);

  return (
    <CommandItem
      {...props}
      onSelect={() => {
        toggleValue(value);
        onSelect?.(value);
      }}
    >
      <CheckIcon className={cn('mr-2 size-4', isSelected ? 'opacity-100' : 'opacity-0')} />
      {children}
    </CommandItem>
  );
}

export function MultiSelectGroup(props: ComponentPropsWithoutRef<typeof CommandGroup>) {
  return <CommandGroup {...props} />;
}

export function MultiSelectSeparator(props: ComponentPropsWithoutRef<typeof CommandSeparator>) {
  return <CommandSeparator {...props} />;
}

// Shared by composed MultiSelect subcomponents.
// eslint-disable-next-line react-refresh/only-export-components
export function useMultiSelectContext() {
  const context = useContext(MultiSelectContext);
  if (context == null) {
    throw new Error('useMultiSelectContext must be used within a MultiSelectContext');
  }
  return context;
}

function debounce<T extends (...args: never[]) => void>(func: T, wait: number): (...args: Parameters<T>) => void {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  return function (this: unknown, ...args: Parameters<T>) {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), wait);
  };
}
