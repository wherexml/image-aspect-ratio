"use client";

import { Keyboard, RotateCcw, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  SHORTCUT_GROUP_LABELS,
  SHORTCUT_GROUP_ORDER,
  formatComboInline,
  formatComboTokens,
  hasNonEmptyTextSelection,
  isArrowOrActivationKey,
  isImeComposing,
  isPopupOrDialogTarget,
  isSliderOrRovingTarget,
  isTextEditableTarget,
  matchesKeyCombo,
  useIsMac,
  type KeyCombo,
  type ShortcutDisplayItem,
  type ShortcutGroup,
  type ToolShortcutDef,
} from "@/lib/keyboard-shortcuts";

export interface ShortcutToastPayload {
  message: string;
  actionLabel?: string;
  shortcutHint?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ActiveToast extends ShortcutToastPayload {
  id: number;
}

interface RegisteredScope {
  id: string;
  title: string;
  items: readonly ShortcutDisplayItem[];
}

interface ShortcutShellContextValue {
  hasShortcuts: boolean;
  helpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
  toggleHelp: () => void;
  registerScope: (scope: RegisteredScope) => void;
  unregisterScope: (id: string) => void;
  showToast: (payload: ShortcutToastPayload) => number;
  dismissToast: (id?: number) => void;
}

const NOOP_CONTEXT: ShortcutShellContextValue = {
  hasShortcuts: false,
  helpOpen: false,
  setHelpOpen: () => {},
  toggleHelp: () => {},
  registerScope: () => {},
  unregisterScope: () => {},
  showToast: () => 0,
  dismissToast: () => {},
};

const ShortcutShellContext = createContext<ShortcutShellContextValue>(NOOP_CONTEXT);

const HELP_COMBO_QUESTION: KeyCombo = { key: "?" };
const HELP_COMBO_SLASH: KeyCombo = { key: "/", mod: true };

export function ShortcutShellProvider({
  routeKey,
  children,
}: {
  routeKey?: string;
  children: ReactNode;
}) {
  const [scopes, setScopes] = useState<RegisteredScope[]>([]);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const toastIdRef = useRef(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  const dismissToast = useCallback((id?: number) => {
    setToast(curr => {
      if (!curr) return null;
      if (id !== undefined && curr.id !== id) return curr;
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      return null;
    });
  }, []);

  const showToast = useCallback((payload: ShortcutToastPayload): number => {
    const nextId = ++toastIdRef.current;
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast({ ...payload, id: nextId });
    const ms = payload.durationMs ?? (payload.onAction ? 8000 : 2800);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToast(curr => (curr && curr.id === nextId ? null : curr));
    }, ms);
    return nextId;
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  // Close help modal and ephemeral toasts when navigating to another tool route.
  useEffect(() => {
    setHelpOpen(false);
    dismissToast();
  }, [routeKey, dismissToast]);

  const registerScope = useCallback((scope: RegisteredScope) => {
    setScopes(prev => {
      const idx = prev.findIndex(s => s.id === scope.id);
      if (idx === -1) return [...prev, scope];
      const next = [...prev];
      next[idx] = scope;
      return next;
    });
  }, []);

  const unregisterScope = useCallback((id: string) => {
    setScopes(prev => prev.filter(s => s.id !== id));
  }, []);

  const hasShortcuts = scopes.some(s => s.items.length > 0);

  const openHelp = useCallback(() => {
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      lastTriggerRef.current = document.activeElement;
    }
    setHelpOpen(true);
  }, []);

  const closeHelp = useCallback(() => {
    setHelpOpen(false);
    requestAnimationFrame(() => {
      const el = lastTriggerRef.current;
      if (el && el.isConnected) {
        el.focus({ preventScroll: true });
      }
    });
  }, []);

  const setHelpOpenWrapped = useCallback(
    (open: boolean) => {
      if (open) openHelp();
      else closeHelp();
    },
    [openHelp, closeHelp],
  );

  const toggleHelp = useCallback(() => {
    setHelpOpen(prev => {
      if (!prev) {
        if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
          lastTriggerRef.current = document.activeElement;
        }
        return true;
      }
      requestAnimationFrame(() => {
        const el = lastTriggerRef.current;
        if (el && el.isConnected) el.focus({ preventScroll: true });
      });
      return false;
    });
  }, []);

  // Global "?" and Cmd/Ctrl+/ toggle for the shortcuts modal when a tool has registered shortcuts.
  useEffect(() => {
    if (!hasShortcuts) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isImeComposing(event)) return;
      if (helpOpen) {
        if (
          event.key === "Escape" ||
          matchesKeyCombo(event, HELP_COMBO_QUESTION) ||
          matchesKeyCombo(event, HELP_COMBO_SLASH)
        ) {
          event.preventDefault();
          closeHelp();
        }
        return;
      }
      if (isTextEditableTarget(event.target)) return;
      if (isPopupOrDialogTarget(event.target)) return;
      if (
        matchesKeyCombo(event, HELP_COMBO_QUESTION) ||
        matchesKeyCombo(event, HELP_COMBO_SLASH)
      ) {
        event.preventDefault();
        openHelp();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [hasShortcuts, helpOpen, openHelp, closeHelp]);

  const activeScope = scopes[scopes.length - 1] ?? null;

  const ctxValue = useMemo<ShortcutShellContextValue>(
    () => ({
      hasShortcuts,
      helpOpen,
      setHelpOpen: setHelpOpenWrapped,
      toggleHelp,
      registerScope,
      unregisterScope,
      showToast,
      dismissToast,
    }),
    [
      hasShortcuts,
      helpOpen,
      setHelpOpenWrapped,
      toggleHelp,
      registerScope,
      unregisterScope,
      showToast,
      dismissToast,
    ],
  );

  return (
    <ShortcutShellContext.Provider value={ctxValue}>
      {children}
      {helpOpen && activeScope && (
        <ShortcutHelpDialog scope={activeScope} onClose={closeHelp} />
      )}
      {toast && <ShortcutToastBar toast={toast} onDismiss={() => dismissToast(toast.id)} />}
    </ShortcutShellContext.Provider>
  );
}

export function useShortcutToast() {
  const { showToast, dismissToast } = useContext(ShortcutShellContext);
  return { showToast, dismissToast };
}

/**
 * Header trigger icon rendered beside V3ThemeControl on desktop viewports
 * only when the current route registers keyboard shortcuts.
 */
export function ShortcutHelpTrigger() {
  const { hasShortcuts, helpOpen, toggleHelp } = useContext(ShortcutShellContext);
  const isMac = useIsMac();
  if (!hasShortcuts) return null;
  const hint = isMac ? "? or ⌘/" : "? or Ctrl+/";
  return (
    <span className="hidden sm:contents">
      <button
        type="button"
        onClick={toggleHelp}
        aria-label="Keyboard shortcuts"
        aria-haspopup="dialog"
        aria-expanded={helpOpen}
        title={`Keyboard shortcuts (${hint})`}
        data-testid="v3-shortcuts-trigger"
        className="v2-icon-btn"
      >
        <Keyboard className="h-4 w-4" aria-hidden="true" />
      </button>
    </span>
  );
}

function KeyCapGroup({ combo, isMac }: { combo: KeyCombo; isMac: boolean }) {
  const tokens = formatComboTokens(combo, isMac);
  return (
    <span className="inline-flex items-center gap-1">
      {tokens.map((tok, i) => (
        <kbd key={`${tok}-${i}`} className="v3-kbd">
          {tok}
        </kbd>
      ))}
    </span>
  );
}

function ShortcutHelpDialog({
  scope,
  onClose,
}: {
  scope: RegisteredScope;
  onClose: () => void;
}) {
  const isMac = useIsMac();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
  }, []);

  const columns = useMemo(() => {
    const map = new Map<ShortcutGroup, ShortcutDisplayItem[]>();
    const allItems: ShortcutDisplayItem[] = [
      ...scope.items,
      {
        id: "__builtin_help",
        group: "general",
        label: "Keyboard shortcuts",
        combo: HELP_COMBO_QUESTION,
        aliases: [HELP_COMBO_SLASH],
      },
    ];
    for (const item of allItems) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    const sections = SHORTCUT_GROUP_ORDER.filter(g => (map.get(g)?.length ?? 0) > 0).map(g => ({
      group: g,
      title: SHORTCUT_GROUP_LABELS[g],
      items: map.get(g)!,
    }));
    const left: typeof sections = [];
    const right: typeof sections = [];
    let leftWeight = 0;
    let rightWeight = 0;
    for (const sec of sections) {
      const weight = sec.items.length + 1.5;
      if (leftWeight <= rightWeight) {
        left.push(sec);
        leftWeight += weight;
      } else {
        right.push(sec);
        rightWeight += weight;
      }
    }
    return [left, right] as const;
  }, [scope.items]);

  const renderSection = (section: {
    group: ShortcutGroup;
    title: string;
    items: ShortcutDisplayItem[];
  }) => (
    <section key={section.group} aria-label={section.title} className="space-y-1.5">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {section.title}
      </h3>
      <ul className="divide-y divide-border/60 rounded-xl border border-border/80 bg-background/60">
        {section.items.map(item => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-2.5 px-3 py-1.5 text-xs"
          >
            <div className="min-w-0">
              <span className="font-medium text-foreground">{item.label}</span>
              {item.note && (
                <span className="ml-1.5 whitespace-nowrap text-[11px] text-muted-foreground">
                  · {item.note}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {item.customTokens ? (
                <span className="inline-flex items-center gap-1">
                  {item.customTokens.map((tok, i) => (
                    <kbd key={`${tok}-${i}`} className="v3-kbd">
                      {tok}
                    </kbd>
                  ))}
                </span>
              ) : (
                item.combo && <KeyCapGroup combo={item.combo} isMac={isMac} />
              )}
              {item.aliases &&
                item.aliases.map((alias, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1.5">
                    <span className="text-[10px] text-muted-foreground">or</span>
                    <KeyCapGroup combo={alias} isMac={isMac} />
                  </span>
                ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div
      className="v3-shortcut-backdrop"
      data-testid="shortcut-help-backdrop"
      onPointerDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcut-help-title"
        className="v3-shortcut-dialog outline-none"
        data-testid="shortcut-help-dialog"
      >
        <div className="v3-shortcut-dialog-head">
          <div className="min-w-0">
            <h2
              id="shortcut-help-title"
              className="font-display text-base font-bold tracking-tight text-foreground"
            >
              Keyboard Shortcuts
            </h2>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{scope.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            data-testid="shortcut-help-close"
            className="v2-icon-btn shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="v3-shortcut-dialog-body">
          <div className="space-y-4">{columns[0].map(renderSection)}</div>
          {columns[1].length > 0 && (
            <div className="space-y-4">{columns[1].map(renderSection)}</div>
          )}
        </div>

        <div className="v3-shortcut-dialog-foot">
          <span>
            Shortcuts pause automatically while typing in inputs. Press{" "}
            <kbd className="v3-kbd">Esc</kbd> to leave an input or close this panel.
          </span>
          <span className="num shrink-0 opacity-75">
            {isMac ? "macOS" : "Windows / Linux"} ·{" "}
            {formatComboInline(HELP_COMBO_SLASH, isMac)}
          </span>
        </div>
      </div>
    </div>
  );
}

function ShortcutToastBar({
  toast,
  onDismiss,
}: {
  toast: ActiveToast;
  onDismiss: () => void;
}) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4"
      aria-live="polite"
      aria-atomic="true"
    >
      <div
        role="status"
        data-testid="shortcut-toast"
        className="v3-shortcut-toast pointer-events-auto"
      >
        <span className="text-xs font-medium">{toast.message}</span>
        {toast.onAction && toast.actionLabel && (
          <button
            type="button"
            onClick={() => {
              toast.onAction?.();
              onDismiss();
            }}
            data-testid="shortcut-toast-action"
            className="v3-shortcut-toast-btn"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>{toast.actionLabel}</span>
            {toast.shortcutHint && (
              <kbd className="v3-shortcut-toast-kbd">{toast.shortcutHint}</kbd>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded-md opacity-70 transition hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/**
 * Registers a tool's keyboard shortcuts onto document keydown with unified IME,
 * text-input, popup/dialog, slider/roving-focus, and text-selection guards,
 * and publishes the display list to the global "?" Shortcut Help dialog.
 */
export function useToolShortcuts({
  scopeTitle,
  shortcuts,
  displayExtras = [],
  enabled = true,
}: {
  scopeTitle: string;
  shortcuts: readonly ToolShortcutDef[];
  displayExtras?: readonly ShortcutDisplayItem[];
  enabled?: boolean;
}) {
  const scopeId = useId();
  const { helpOpen, registerScope, unregisterScope } = useContext(ShortcutShellContext);

  const shortcutsRef = useRef(shortcuts);
  shortcutsRef.current = shortcuts;
  const helpOpenRef = useRef(helpOpen);
  helpOpenRef.current = helpOpen;

  // Compute a stable signature for display items so registration only updates when the table changes.
  const displayItems = useMemo<ShortcutDisplayItem[]>(() => {
    const fromDefs: ShortcutDisplayItem[] = shortcuts
      .filter(s => !s.hiddenInHelp)
      .map(s => ({
        id: s.id,
        group: s.group,
        label: s.label,
        combo: s.combo,
        ...(s.aliases !== undefined ? { aliases: s.aliases } : {}),
        ...(s.customTokens !== undefined ? { customTokens: s.customTokens } : {}),
        ...(s.note !== undefined ? { note: s.note } : {}),
      }));
    return [...fromDefs, ...displayExtras];
  }, [shortcuts, displayExtras]);

  const displayKey = useMemo(
    () =>
      displayItems
        .map(d => `${d.id}:${d.label}:${d.combo?.key ?? ""}:${d.customTokens?.join(",") ?? ""}`)
        .join("|"),
    [displayItems],
  );

  const latestDisplayRef = useRef(displayItems);
  latestDisplayRef.current = displayItems;

  useEffect(() => {
    if (!enabled) {
      unregisterScope(scopeId);
      return;
    }
    registerScope({ id: scopeId, title: scopeTitle, items: latestDisplayRef.current });
    return () => unregisterScope(scopeId);
  }, [enabled, scopeId, scopeTitle, displayKey, registerScope, unregisterScope]);

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isImeComposing(event)) return;
      if (helpOpenRef.current) return;

      const target = event.target;
      if (isPopupOrDialogTarget(target)) return;

      const inTextInput = isTextEditableTarget(target);
      if (inTextInput) {
        // Pressing Escape inside a regular input blurs it so canvas shortcuts resume cleanly.
        if (event.key === "Escape" && target instanceof HTMLElement) {
          target.blur();
          event.preventDefault();
          return;
        }
      }

      const inRoving = isSliderOrRovingTarget(target);

      for (const def of shortcutsRef.current) {
        if (inTextInput && !def.allowInInput) continue;

        const candidates: KeyCombo[] = def.extraCombos
          ? [def.combo, ...def.extraCombos]
          : [def.combo];
        const matched = candidates.some(c => matchesKeyCombo(event, c));
        if (!matched) continue;

        if (inRoving && !def.allowInRoving && !event.metaKey && !event.ctrlKey) {
          if (isArrowOrActivationKey(event.key)) continue;
        }

        if (def.requireNoTextSelection && hasNonEmptyTextSelection()) {
          continue;
        }

        if (def.when && !def.when()) {
          continue;
        }

        const result = def.handler(event);
        if (result !== false) {
          event.preventDefault();
        }
        return;
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
