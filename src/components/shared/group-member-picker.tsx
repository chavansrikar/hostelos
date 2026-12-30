"use client";

import { useEffect, useState } from "react";
import { Plus, Search, Users, X } from "lucide-react";
import { useApp } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/misc";
import { MAX_GROUP_COMPANIONS, type GroupMate } from "@/lib/domain/group";

/**
 * Companion picker for group exit requests: search same-hostel available
 * students (max 5 companions + lead = 6), add/remove chips, and show the lead
 * badge. Search runs through the demo snapshot or the Neon mates route.
 */
export function GroupMemberPicker({
  lead,
  selected,
  onChange,
  onSearch,
  error = false,
  onClearError,
}: {
  lead: { fullName: string; rollNo: string; roomNumber: string };
  selected: GroupMate[];
  onChange: (next: GroupMate[]) => void;
  onSearch: (query: string, signal?: AbortSignal) => Promise<GroupMate[]>;
  error?: boolean;
  onClearError?: () => void;
}) {
  const { t } = useApp();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [results, setResults] = useState<GroupMate[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchFailed, setSearchFailed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(() => {
      async function run() {
        setLoading(true);
        setSearchFailed(false);
        try {
          const rows = await onSearch(debounced, controller.signal);
          if (!active) return;
          setResults(Array.isArray(rows) ? rows : []);
        } catch {
          if (!active || controller.signal.aborted) return;
          setSearchFailed(true);
          setResults([]);
        } finally {
          if (active) setLoading(false);
        }
      }
      void run();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [debounced, onSearch]);

  const selectedIds = new Set(selected.map((m) => m.id));
  const maxed = selected.length >= MAX_GROUP_COMPANIONS;
  const visibleResults = results.filter((m) => !selectedIds.has(m.id));

  const addMate = (mate: GroupMate) => {
    if (selected.length >= MAX_GROUP_COMPANIONS || selectedIds.has(mate.id)) return;
    onChange([...selected, mate]);
    onClearError?.();
  };
  const removeMate = (id: string) => {
    onChange(selected.filter((m) => m.id !== id));
    onClearError?.();
  };

  return (
    <Card data-testid="group-picker">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="size-4 text-brand" aria-hidden="true" />
          {t("group.title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs leading-relaxed text-muted-foreground">{t("group.hint")}</p>

        <div className="rounded-xl border border-border bg-surface-2/60 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-foreground">{lead.fullName}</span>
            <Badge tone="brand">{t("group.leadBadge")}</Badge>
            <span className="text-xs font-semibold text-brand">{t("group.you")}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t("group.meta", { rollNo: lead.rollNo || "—", roomNumber: lead.roomNumber || "—" })}
          </p>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("group.selectedLabel")}
          </p>
          {selected.length === 0 ? (
            <p className="text-sm text-muted-foreground" data-testid="group-empty">
              {t("group.empty")}
            </p>
          ) : (
            <ul className="space-y-1.5" data-testid="group-selected">
              {selected.map((m) => (
                <li
                  key={m.id}
                  data-testid={`group-selected-${m.id}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-brand/25 bg-brand-50/50 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{m.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {t("group.meta", { rollNo: m.rollNo, roomNumber: m.roomNumber || "—" })}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={t("group.remove", { name: m.fullName })}
                    data-testid={`group-remove-${m.id}`}
                    onClick={() => removeMate(m.id)}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs font-medium text-muted-foreground" data-testid="group-size">
            {t("group.size", { count: 1 + selected.length })}
          </p>
        </div>

        {error ? (
          <Alert tone="danger" className="py-2 text-sm" data-testid="group-error">
            {t("group.invalidMembers")}
          </Alert>
        ) : null}

        <div>
          <label
            htmlFor="group-mate-search"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            {t("group.searchLabel")}
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="group-mate-search"
              data-testid="group-mate-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("group.searchPlaceholder")}
              className="pl-9"
              autoComplete="off"
              disabled={maxed}
            />
          </div>
          {maxed ? (
            <p className="mt-1.5 text-xs font-medium text-warning" data-testid="group-max-reached">
              {t("group.maxReached")}
            </p>
          ) : null}
        </div>

        {!maxed ? (
          <div aria-live="polite">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("group.resultsLabel")}
            </p>
            {loading ? (
              <p className="text-sm text-muted-foreground" data-testid="group-search-loading">
                {t("group.searching")}
              </p>
            ) : searchFailed ? (
              <p className="text-sm font-medium text-danger" role="alert" data-testid="group-search-error">
                {t("group.searchError")}
              </p>
            ) : visibleResults.length === 0 ? (
              <p className="text-sm text-muted-foreground" data-testid="group-no-results">
                {t("group.noResults")}
              </p>
            ) : (
              <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1" data-testid="group-results">
                {visibleResults.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => addMate(m)}
                      data-testid={`group-add-${m.id}`}
                      className="focus-ring flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left transition-colors hover:border-brand/50 hover:bg-brand-50/40"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">{m.fullName}</span>
                        <span className="block text-xs text-muted-foreground">
                          {t("group.meta", { rollNo: m.rollNo, roomNumber: m.roomNumber || "—" })}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand">
                        <Plus className="size-4" aria-hidden="true" />
                        {t("group.add")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
