// Popup tab selection (spec §4.2). Selection, roving tabIndex and both panels' visibility are
// applied synchronously, so a slow refresh can never leave the tab list half updated. Each
// selection gets a generation number; a refresh that completes after a newer selection is
// reported as stale. Only the latest selection is persisted.

import type { KeyValueStore } from "../shared/platform";

export interface TabEntryLike {
  id: string;
  panel: HTMLElement;
  tabButton: HTMLButtonElement;
  refresh(): Promise<void>;
}

export interface TabSelector {
  /** Selects a tab. Resolves true if this selection is still the latest after its refresh. */
  select(id: string): Promise<boolean>;
  /** The currently selected tab id. */
  current(): string | null;
}

export function createTabSelector(
  entries: readonly TabEntryLike[],
  store: KeyValueStore,
  key: string,
): TabSelector {
  let generation = 0;
  let selected: string | null = null;

  const select = async (id: string): Promise<boolean> => {
    const target = entries.find((entry) => entry.id === id);
    if (!target) return false;
    generation += 1;
    const mine = generation;
    selected = id;

    for (const entry of entries) {
      const isSelected = entry === target;
      entry.tabButton.setAttribute("aria-selected", isSelected ? "true" : "false");
      entry.tabButton.tabIndex = isSelected ? 0 : -1;
      entry.panel.hidden = !isSelected;
    }
    // Written at selection time, so the last write is always the latest selection.
    void store.set(key, id).catch(() => undefined);

    try {
      await target.refresh();
    } catch {
      // A failed refresh leaves the panel as it was; selection state is already consistent.
    }
    return mine === generation;
  };

  return { select, current: () => selected };
}
