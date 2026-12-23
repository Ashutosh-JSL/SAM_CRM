"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isBefore,
  isSameDay,
  isSameMonth,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subYears,
} from "date-fns";
import { cn } from "@/app/lib/utils";
import { Button } from "@/app/components/button";

interface DateRangePickerProps {
  id?: string;
  startDate?: Date;
  endDate?: Date;
  onRangeChange: (start: Date | undefined, end: Date | undefined) => void;
  className?: string;
  placeholder?: string;
}

type PopoverRect = {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
};

type Preset = {
  label: string;
  getValue: () => { start: Date; end: Date };
};

const DESKTOP_POPOVER_WIDTH = 720;
const VIEWPORT_PADDING = 8;
const POPOVER_OFFSET = 6;
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

const presets: Preset[] = [
  {
    label: "Today",
    getValue: () => {
      const today = startOfDay(new Date());
      return { start: today, end: today };
    },
  },
  {
    label: "Last 7 days",
    getValue: () => {
      const today = startOfDay(new Date());
      return { start: subDays(today, 6), end: today };
    },
  },
  {
    label: "Last 30 days",
    getValue: () => {
      const today = startOfDay(new Date());
      return { start: subDays(today, 29), end: today };
    },
  },
  {
    label: "Last 90 days",
    getValue: () => {
      const today = startOfDay(new Date());
      return { start: subDays(today, 89), end: today };
    },
  },
  {
    label: "Last year",
    getValue: () => {
      const today = startOfDay(new Date());
      return { start: subYears(today, 1), end: today };
    },
  },
  {
    label: "This month",
    getValue: () => {
      const today = startOfDay(new Date());
      return { start: startOfMonth(today), end: endOfMonth(today) };
    },
  },
];

function buildMonthGrid(monthDate: Date): Date[] {
  const monthStart = startOfMonth(monthDate);
  const monthEnd = endOfMonth(monthDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  const days: Date[] = [];
  let cursor = gridStart;
  while (!isAfter(cursor, gridEnd)) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}

function CalendarMonth({
  monthDate,
  rangeStart,
  rangeEnd,
  onDayClick,
  onDayHover,
}: {
  monthDate: Date;
  rangeStart?: Date;
  rangeEnd?: Date;
  onDayClick: (day: Date) => void;
  onDayHover: (day: Date | undefined) => void;
}) {
  const days = React.useMemo(() => buildMonthGrid(monthDate), [monthDate]);

  return (
    <div className="min-w-0 flex-1">
      <div className="mb-3 grid grid-cols-7 text-center">
        {WEEKDAYS.map((weekday) => (
          <span
            key={weekday}
            className="py-1 text-[11px] font-semibold tracking-wider text-slate-400"
          >
            {weekday}
          </span>
        ))}
      </div>

      <div
        className="grid grid-cols-7 gap-y-1 text-center"
        onMouseLeave={() => onDayHover(undefined)}
      >
        {days.map((day) => {
          const inCurrentMonth = isSameMonth(day, monthDate);
          const today = isToday(day);
          const isStart = Boolean(rangeStart && isSameDay(day, rangeStart));
          const isEnd = Boolean(rangeEnd && isSameDay(day, rangeEnd));
          const isSelected = isStart || isEnd;
          const isSingleDay = isStart && isEnd;
          const inRange = Boolean(
            rangeStart &&
              rangeEnd &&
              isAfter(day, rangeStart) &&
              isBefore(day, rangeEnd),
          );

          const hasBandRight = Boolean(
            inCurrentMonth &&
              rangeStart &&
              rangeEnd &&
              !isSingleDay &&
              (isStart || inRange),
          );
          const hasBandLeft = Boolean(
            inCurrentMonth &&
              rangeStart &&
              rangeEnd &&
              !isSingleDay &&
              (isEnd || inRange),
          );

          return (
            <div
              key={day.toISOString()}
              className="relative flex h-9 items-center justify-center"
            >
              {hasBandLeft ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0.5 left-0 right-1/2 bg-[#1e3a5f]/10"
                />
              ) : null}
              {hasBandRight ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0.5 left-1/2 right-0 bg-[#1e3a5f]/10"
                />
              ) : null}
              <button
                type="button"
                aria-label={format(day, "MMMM d, yyyy")}
                aria-pressed={isSelected}
                onClick={() => onDayClick(day)}
                onMouseEnter={() => onDayHover(day)}
                className={cn(
                  "relative z-10 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-xs transition-colors",
                  !inCurrentMonth && "text-slate-300 hover:bg-slate-100 hover:text-slate-500",
                  inCurrentMonth &&
                    !isSelected &&
                    !inRange &&
                    "font-medium text-slate-800 hover:bg-slate-100",
                  inCurrentMonth &&
                    inRange &&
                    !isSelected &&
                    "font-medium text-[#1e3a5f] hover:bg-[#1e3a5f]/15",
                  today &&
                    !isSelected &&
                    inCurrentMonth &&
                    "font-semibold text-[#1e3a5f] ring-1 ring-[#1e3a5f]/50",
                  isSelected &&
                    "bg-gradient-to-b from-[#254773] to-[#193252] font-semibold text-white shadow-xs hover:from-[#1f3d63] hover:to-[#13263f]",
                )}
              >
                {format(day, "d")}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DateRangePicker({
  id,
  startDate,
  endDate,
  onRangeChange,
  className,
  placeholder = "Select date range",
}: DateRangePickerProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [popoverRect, setPopoverRect] = React.useState<PopoverRect | null>(
    null,
  );
  const [isMobile, setIsMobile] = React.useState(false);
  const [viewMonth, setViewMonth] = React.useState<Date>(() =>
    startOfMonth(new Date()),
  );
  const [draftStart, setDraftStart] = React.useState<Date | undefined>(
    startDate,
  );
  const [draftEnd, setDraftEnd] = React.useState<Date | undefined>(endDate);
  const [hoveredDate, setHoveredDate] = React.useState<Date | undefined>(
    undefined,
  );

  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const popoverRef = React.useRef<HTMLDivElement>(null);

  const computeRect = React.useCallback((): {
    rect: PopoverRect;
    mobile: boolean;
  } | null => {
    const trigger = triggerRef.current;
    if (!trigger) return null;
    const triggerRect = trigger.getBoundingClientRect();
    const mobile = window.innerWidth < 680;
    const width = mobile
      ? Math.min(window.innerWidth - VIEWPORT_PADDING * 2, 360)
      : Math.min(DESKTOP_POPOVER_WIDTH, window.innerWidth - VIEWPORT_PADDING * 2);
    const estimatedHeight = mobile ? 460 : 370;
    const spaceBelow =
      window.innerHeight - triggerRect.bottom - VIEWPORT_PADDING - POPOVER_OFFSET;
    const spaceAbove = triggerRect.top - VIEWPORT_PADDING - POPOVER_OFFSET;
    const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const left = Math.min(
      Math.max(VIEWPORT_PADDING, triggerRect.left),
      Math.max(VIEWPORT_PADDING, window.innerWidth - width - VIEWPORT_PADDING),
    );
    return {
      mobile,
      rect: openUpward
        ? {
            bottom: window.innerHeight - triggerRect.top + POPOVER_OFFSET,
            left,
            width,
          }
        : {
            top: triggerRect.bottom + POPOVER_OFFSET,
            left,
            width,
          },
    };
  }, []);

  React.useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (triggerRef.current?.contains(target) ||
          popoverRef.current?.contains(target))
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleReposition = () => {
      const next = computeRect();
      if (next) {
        setPopoverRect(next.rect);
        setIsMobile(next.mobile);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, {
      capture: true,
      passive: true,
    });

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, { capture: true });
    };
  }, [computeRect, isOpen]);

  const handleToggle = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    const next = computeRect();
    if (!next) return;
    setDraftStart(startDate ? startOfDay(startDate) : undefined);
    setDraftEnd(endDate ? startOfDay(endDate) : undefined);
    setHoveredDate(undefined);
    setViewMonth(startOfMonth(endDate ?? startDate ?? new Date()));
    setPopoverRect(next.rect);
    setIsMobile(next.mobile);
    setIsOpen(true);
  };

  const handleDayClick = (rawDay: Date) => {
    const day = startOfDay(rawDay);
    if (!draftStart || (draftStart && draftEnd)) {
      setDraftStart(day);
      setDraftEnd(undefined);
      setHoveredDate(undefined);
      return;
    }
    if (isBefore(day, draftStart)) {
      setDraftEnd(draftStart);
      setDraftStart(day);
    } else {
      setDraftEnd(day);
    }
    setHoveredDate(undefined);
  };

  const handlePreset = (preset: Preset) => {
    const { start, end } = preset.getValue();
    setDraftStart(start);
    setDraftEnd(end);
    setHoveredDate(undefined);
    onRangeChange(start, end);
    setIsOpen(false);
  };

  const handleClearRange = () => {
    setDraftStart(undefined);
    setDraftEnd(undefined);
    setHoveredDate(undefined);
    onRangeChange(undefined, undefined);
  };

  const handleApply = () => {
    if (!draftStart) return;
    const finalEnd = draftEnd ?? draftStart;
    onRangeChange(draftStart, finalEnd);
    setIsOpen(false);
  };

  // Live hover preview range when start is chosen and end isn't yet locked
  let previewStart = draftStart;
  let previewEnd = draftEnd;
  if (draftStart && !draftEnd && hoveredDate) {
    if (isBefore(hoveredDate, draftStart)) {
      previewStart = hoveredDate;
      previewEnd = draftStart;
    } else {
      previewStart = draftStart;
      previewEnd = hoveredDate;
    }
  }

  const leftMonth = subMonths(viewMonth, 1);
  const rightMonth = viewMonth;

  const hasValue = Boolean(startDate || endDate);
  const displayText =
    startDate && endDate
      ? isSameDay(startDate, endDate)
        ? format(startDate, "MMM d, yyyy")
        : `${format(startDate, "MMM d, yyyy")} – ${format(endDate, "MMM d, yyyy")}`
      : startDate
        ? `From ${format(startDate, "MMM d, yyyy")}`
        : endDate
          ? `Until ${format(endDate, "MMM d, yyyy")}`
          : placeholder;

  const canApply = Boolean(draftStart);
  const footerText = !draftStart
    ? "Click to select start date"
    : !draftEnd
      ? `Start: ${format(draftStart, "MMM d, yyyy")} · Click to select end date`
      : `${format(draftStart, "MMM d, yyyy")} – ${format(draftEnd, "MMM d, yyyy")} (${differenceInCalendarDays(draftEnd, draftStart) + 1} ${differenceInCalendarDays(draftEnd, draftStart) === 0 ? "day" : "days"})`;

  const isPresetActive = (preset: Preset) => {
    if (!draftStart || !draftEnd) return false;
    const { start, end } = preset.getValue();
    return isSameDay(draftStart, start) && isSameDay(draftEnd, end);
  };

  return (
    <div className={cn("relative w-full min-w-0", className)}>
      <Button
        id={id}
        ref={triggerRef}
        type="button"
        variant="outline"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={handleToggle}
        className={cn(
          "h-11 w-full justify-between gap-2 rounded-lg border-slate-200 bg-white px-3 py-0 text-left text-base font-normal text-slate-900 shadow-none ring-offset-0 hover:border-slate-300 hover:bg-white hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[#1e3a5f]/15 focus-visible:ring-offset-0 sm:h-9 sm:text-xs",
          isOpen && "border-[#1e3a5f] ring-2 ring-[#1e3a5f]/15",
          hasValue && "pr-8",
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span
            className={cn(
              "truncate",
              hasValue ? "font-medium text-slate-900" : "text-slate-500",
            )}
          >
            {displayText}
          </span>
        </span>
        {!hasValue ? (
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150",
              isOpen && "rotate-180 text-[#1e3a5f]",
            )}
          />
        ) : null}
      </Button>

      {hasValue ? (
        <button
          type="button"
          aria-label="Clear date range"
          onClick={handleClearRange}
          className="absolute top-1/2 right-2 inline-flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}

      {isOpen && popoverRect && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={popoverRef}
              role="dialog"
              aria-label="Select date range"
              style={{
                position: "fixed",
                top: popoverRect.top,
                bottom: popoverRect.bottom,
                left: popoverRect.left,
                width: popoverRect.width,
              }}
              className="z-50 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
            >
              <div className={cn("flex", isMobile ? "flex-col" : "flex-row")}>
                {/* Quick Select Sidebar */}
                <aside
                  className={cn(
                    "shrink-0 bg-gradient-to-b from-[#fafcfe] to-[#f4f7fb]",
                    isMobile
                      ? "border-b border-slate-100 p-3"
                      : "w-[158px] border-r border-slate-100 py-4",
                  )}
                >
                  <p
                    className={cn(
                      "text-[10px] font-semibold uppercase tracking-widest text-slate-400",
                      isMobile ? "mb-2" : "mb-2.5 px-4",
                    )}
                  >
                    Quick Select
                  </p>
                  <div
                    className={cn(
                      isMobile
                        ? "flex flex-wrap gap-1.5"
                        : "flex flex-col gap-0.5 px-2",
                    )}
                  >
                    {presets.map((preset) => {
                      const active = isPresetActive(preset);
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => handlePreset(preset)}
                          className={cn(
                            "cursor-pointer rounded-md text-left text-xs transition-colors",
                            isMobile
                              ? "border border-slate-200 px-2.5 py-1 font-medium"
                              : "px-2.5 py-2",
                            active
                              ? "bg-[#1e3a5f]/10 font-semibold text-[#1e3a5f]"
                              : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                          )}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                  <div
                    className={cn(
                      isMobile
                        ? "mt-2 border-t border-slate-100 pt-2"
                        : "mx-3 mt-3 border-t border-slate-100 pt-2.5",
                    )}
                  >
                    <button
                      type="button"
                      onClick={handleClearRange}
                      className={cn(
                        "cursor-pointer rounded-md text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 hover:text-rose-700",
                        isMobile ? "px-2 py-1" : "w-full px-1.5 py-1.5 text-left",
                      )}
                    >
                      Clear range
                    </button>
                  </div>
                </aside>

                {/* Dual-month Calendar Panel */}
                <div className="min-w-0 flex-1 px-4 pt-4 pb-3 sm:px-5">
                  {/* Navigation + Month Headings */}
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      aria-label="Previous month"
                      onClick={() => setViewMonth((prev) => subMonths(prev, 1))}
                      className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    {isMobile ? (
                      <h3 className="text-center text-xs font-bold uppercase tracking-wider text-slate-900">
                        {format(rightMonth, "MMMM yyyy")}
                      </h3>
                    ) : (
                      <div className="grid flex-1 grid-cols-2 gap-6">
                        <h3 className="text-center text-xs font-bold uppercase tracking-wider text-slate-900">
                          {format(leftMonth, "MMMM yyyy")}
                        </h3>
                        <h3 className="text-center text-xs font-bold uppercase tracking-wider text-slate-900">
                          {format(rightMonth, "MMMM yyyy")}
                        </h3>
                      </div>
                    )}

                    <button
                      type="button"
                      aria-label="Next month"
                      onClick={() => setViewMonth((prev) => addMonths(prev, 1))}
                      className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Month Grids */}
                  {isMobile ? (
                    <CalendarMonth
                      monthDate={rightMonth}
                      rangeStart={previewStart}
                      rangeEnd={previewEnd}
                      onDayClick={handleDayClick}
                      onDayHover={setHoveredDate}
                    />
                  ) : (
                    <div className="flex items-start gap-5">
                      <CalendarMonth
                        monthDate={leftMonth}
                        rangeStart={previewStart}
                        rangeEnd={previewEnd}
                        onDayClick={handleDayClick}
                        onDayHover={setHoveredDate}
                      />
                      <span
                        aria-hidden="true"
                        className="my-2 w-px self-stretch bg-slate-100"
                      />
                      <CalendarMonth
                        monthDate={rightMonth}
                        rangeStart={previewStart}
                        rangeEnd={previewEnd}
                        onDayClick={handleDayClick}
                        onDayHover={setHoveredDate}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-gradient-to-b from-[#f8fafc] to-[#f1f5f9] px-4 py-2.5 sm:px-5">
                <p className="truncate text-xs text-slate-500">{footerText}</p>
                <Button
                  type="button"
                  size="sm"
                  disabled={!canApply}
                  onClick={handleApply}
                  className="h-8 shrink-0 cursor-pointer rounded-md bg-gradient-to-b from-[#254773] to-[#193252] px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] hover:from-[#1f3d63] hover:to-[#13263f] disabled:cursor-not-allowed disabled:bg-[#1e3a5f]/40 disabled:from-transparent disabled:to-transparent disabled:text-white"
                >
                  Apply
                </Button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

// Filter persistence hook
export function useFilterPersistence<T extends Record<string, unknown>>(
  key: string,
  defaultFilters: T,
): [T, (filters: T) => void, () => void] {
  const [filters, setFiltersState] = React.useState<T>(() => {
    if (typeof window === "undefined") return defaultFilters;
    try {
      const saved = localStorage.getItem(`filters_${key}`);
      return saved ? (JSON.parse(saved) as T) : defaultFilters;
    } catch {
      return defaultFilters;
    }
  });

  const setFilters = React.useCallback(
    (newFilters: T) => {
      setFiltersState(newFilters);
      try {
        localStorage.setItem(`filters_${key}`, JSON.stringify(newFilters));
      } catch {
        // Ignore localStorage errors
      }
    },
    [key],
  );

  const resetFilters = React.useCallback(() => {
    setFiltersState(defaultFilters);
    try {
      localStorage.removeItem(`filters_${key}`);
    } catch {
      // Ignore
    }
  }, [key, defaultFilters]);

  return [filters, setFilters, resetFilters];
}
