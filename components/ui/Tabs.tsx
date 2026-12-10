'use client';

import { motion } from 'framer-motion';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from './cn';

export interface TabItem {
  id: string;
  label: string;
  /** Optional count pill (e.g. number of tracked items in a stage). */
  count?: number;
  /** Panel content. Omit to use Tabs as a filter bar only. */
  content?: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  /** Controlled value. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (id: string) => void;
  /** Accessible name for the tab list. */
  label: string;
  className?: string;
}

/**
 * WAI-ARIA tabs with automatic activation: ←/→ move, Home/End jump.
 * The active indicator slides between tabs (disabled by reduced motion).
 */
export function Tabs({ items, value, defaultValue, onValueChange, label, className }: TabsProps) {
  const baseId = useId();
  const [inner, setInner] = useState(defaultValue ?? items[0]?.id);
  const active = value ?? inner;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (id: string) => {
    if (value === undefined) setInner(id);
    onValueChange?.(id);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = items.length - 1;
    const next =
      e.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : e.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    refs.current[next]?.focus();
    select(items[next].id);
  };

  const hasPanels = items.some((t) => t.content !== undefined);

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--hh-border)]">
        {items.map((t, i) => {
          const selected = t.id === active;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              role="tab"
              type="button"
              id={`${baseId}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={hasPanels ? `${baseId}-panel-${t.id}` : undefined}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(t.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                'relative flex h-10 items-center gap-2 whitespace-nowrap rounded-t-control px-3 text-sm font-medium transition-colors duration-150',
                'focus-visible:outline-offset-[-2px]',
                selected ? 'text-fg' : 'text-fg-muted hover:text-fg',
              )}
            >
              {t.label}
              {t.count !== undefined && (
                <span
                  className={cn(
                    'tabular rounded-full px-1.5 text-xs',
                    selected ? 'bg-accent-soft text-violet-300' : 'bg-surface-2 text-fg-muted',
                  )}
                >
                  {t.count}
                </span>
              )}
              {selected && (
                <motion.span
                  layoutId={`${baseId}-indicator`}
                  className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-accent-text"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
      {hasPanels &&
        items.map((t) => (
          <div
            key={t.id}
            role="tabpanel"
            id={`${baseId}-panel-${t.id}`}
            aria-labelledby={`${baseId}-tab-${t.id}`}
            hidden={t.id !== active}
            tabIndex={0}
            className="pt-5 focus-visible:outline-offset-4"
          >
            {t.content}
          </div>
        ))}
    </div>
  );
}
