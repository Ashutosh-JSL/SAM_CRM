'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

export type CustomSelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

type CustomSelectProps = {
  id?: string;
  options: CustomSelectOption[];
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  disabled?: boolean;
  hasError?: boolean;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
  className?: string;
  size?: 'sm' | 'md';
  emptyMessage?: string;
  minMenuWidth?: number;
};

type MenuRect = {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
};

const MAX_MENU_HEIGHT = 240;
const VIEWPORT_PADDING = 8;
const MENU_OFFSET = 4;

export default function CustomSelect({
  id,
  options,
  value,
  onChange,
  onBlur,
  placeholder = 'Select option',
  disabled = false,
  hasError = false,
  ariaLabel,
  ariaDescribedBy,
  ariaInvalid,
  className = '',
  size = 'sm',
  emptyMessage = 'No options available',
  minMenuWidth,
}: CustomSelectProps) {
  const generatedId = useId();
  const listboxId = `${id ?? generatedId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuRect, setMenuRect] = useState<MenuRect | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value],
  );

  const computeMenuRect = useCallback((): MenuRect | null => {
    const trigger = triggerRef.current;
    if (!trigger) {
      return null;
    }

    const rect = trigger.getBoundingClientRect();
    const spaceBelow =
      window.innerHeight - rect.bottom - VIEWPORT_PADDING - MENU_OFFSET;
    const spaceAbove = rect.top - VIEWPORT_PADDING - MENU_OFFSET;
    const openUpward = spaceBelow < 160 && spaceAbove > spaceBelow;
    const availableSpace = Math.max(
      120,
      Math.min(MAX_MENU_HEIGHT, openUpward ? spaceAbove : spaceBelow),
    );
    const width = Math.max(rect.width, minMenuWidth ?? 0);
    const clampedLeft = Math.min(
      Math.max(VIEWPORT_PADDING, rect.left),
      Math.max(VIEWPORT_PADDING, window.innerWidth - width - VIEWPORT_PADDING),
    );

    return openUpward
      ? {
          bottom: window.innerHeight - rect.top + MENU_OFFSET,
          left: clampedLeft,
          width,
          maxHeight: availableSpace,
        }
      : {
          top: rect.bottom + MENU_OFFSET,
          left: clampedLeft,
          width,
          maxHeight: availableSpace,
        };
  }, [minMenuWidth]);

  const findNextEnabledIndex = useCallback(
    (start: number, direction: 1 | -1) => {
      if (options.length === 0) {
        return -1;
      }
      for (let i = 0; i < options.length; i += 1) {
        const index = (start + direction * i + options.length) % options.length;
        if (!options[index]?.disabled) {
          return index;
        }
      }
      return -1;
    },
    [options],
  );

  const closeMenu = useCallback(
    (notifyBlur = false) => {
      setIsOpen(false);
      setActiveIndex(-1);
      if (notifyBlur) {
        onBlur?.();
      }
    },
    [onBlur],
  );

  const openMenu = useCallback(
    (preferredIndex?: number) => {
      if (disabled) {
        return;
      }
      const nextRect = computeMenuRect();
      if (!nextRect) {
        return;
      }
      setMenuRect(nextRect);
      setIsOpen(true);

      if (preferredIndex !== undefined) {
        setActiveIndex(preferredIndex);
        return;
      }
      const selectedIdx = options.findIndex(
        (opt) => opt.value === value && !opt.disabled,
      );
      setActiveIndex(
        selectedIdx >= 0 ? selectedIdx : findNextEnabledIndex(0, 1),
      );
    },
    [computeMenuRect, disabled, findNextEnabledIndex, options, value],
  );

  const selectIndex = useCallback(
    (index: number) => {
      const option = options[index];
      if (!option || option.disabled) {
        return;
      }
      onChange(option.value);
      setIsOpen(false);
      setActiveIndex(-1);
      triggerRef.current?.focus();
    },
    [onChange, options],
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        (triggerRef.current?.contains(target) ||
          menuRef.current?.contains(target))
      ) {
        return;
      }
      closeMenu(true);
    };

    const handleReposition = () => {
      const nextRect = computeMenuRect();
      if (nextRect) {
        setMenuRect(nextRect);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, {
      capture: true,
      passive: true,
    });

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, { capture: true });
    };
  }, [closeMenu, computeMenuRect, isOpen]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0 || !menuRef.current) {
      return;
    }
    const activeEl = menuRef.current.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) {
      return;
    }

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        if (!isOpen) {
          openMenu();
        } else {
          setActiveIndex((current) => findNextEnabledIndex(current + 1, 1));
        }
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        if (!isOpen) {
          openMenu(findNextEnabledIndex(options.length - 1, -1));
        } else {
          setActiveIndex((current) => findNextEnabledIndex(current - 1, -1));
        }
        break;
      }
      case 'Home': {
        if (isOpen) {
          event.preventDefault();
          setActiveIndex(findNextEnabledIndex(0, 1));
        }
        break;
      }
      case 'End': {
        if (isOpen) {
          event.preventDefault();
          setActiveIndex(findNextEnabledIndex(options.length - 1, -1));
        }
        break;
      }
      case 'Enter':
      case ' ': {
        event.preventDefault();
        if (!isOpen) {
          openMenu();
        } else if (activeIndex >= 0) {
          selectIndex(activeIndex);
        }
        break;
      }
      case 'Escape': {
        if (isOpen) {
          event.preventDefault();
          closeMenu(false);
          triggerRef.current?.focus();
        }
        break;
      }
      case 'Tab': {
        if (isOpen) {
          closeMenu(true);
        }
        break;
      }
      default:
        break;
    }
  };

  const sizeClass =
    size === 'md'
      ? 'h-11 sm:h-10 text-base sm:text-sm'
      : 'h-11 sm:h-9 text-base sm:text-xs';

  const borderClass = hasError
    ? 'border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-100'
    : isOpen
      ? 'border-[#1e3a5f] ring-2 ring-[#1e3a5f]/15'
      : 'border-slate-200 hover:border-slate-300 focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15';

  const activeOptionId =
    isOpen && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-activedescendant={activeOptionId}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid ?? (hasError || undefined)}
        aria-describedby={ariaDescribedBy}
        onClick={() => {
          if (isOpen) {
            closeMenu(false);
          } else {
            openMenu();
          }
        }}
        onBlur={() => {
          if (!isOpen) {
            onBlur?.();
          }
        }}
        onKeyDown={handleKeyDown}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border bg-white px-3 text-left outline-none transition-colors duration-150 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-500 ${sizeClass} ${borderClass} ${className}`}
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            selectedOption ? 'text-slate-900' : 'text-slate-500'
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[#1e3a5f]' : ''
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {isOpen && menuRect && typeof document !== 'undefined'
        ? createPortal(
            <ul
              ref={menuRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              style={{
                position: 'fixed',
                top: menuRect.top,
                bottom: menuRect.bottom,
                left: menuRect.left,
                width: menuRect.width,
                maxHeight: menuRect.maxHeight,
              }}
              className="z-50 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
            >
              {options.length === 0 ? (
                <li className="px-2.5 py-2 text-xs text-slate-500">
                  {emptyMessage}
                </li>
              ) : (
                options.map((option, index) => {
                  const isSelected = option.value === value;
                  const isActive = index === activeIndex;

                  return (
                    <li
                      key={`${option.value}-${index}`}
                      id={`${listboxId}-opt-${index}`}
                      data-option-index={index}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={option.disabled || undefined}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => {
                        if (!option.disabled) {
                          setActiveIndex(index);
                        }
                      }}
                      onClick={() => selectIndex(index)}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs transition-colors ${
                        option.disabled
                          ? 'cursor-not-allowed text-slate-400'
                          : isSelected
                            ? 'bg-[#1e3a5f]/8 font-semibold text-[#1e3a5f]'
                            : isActive
                              ? 'bg-slate-100 text-slate-900'
                              : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{option.label}</span>
                      {isSelected ? (
                        <svg
                          className="h-3.5 w-3.5 shrink-0 text-[#1e3a5f]"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2.2}
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      ) : null}
                    </li>
                  );
                })
              )}
            </ul>,
            document.body,
          )
        : null}
    </>
  );
}
