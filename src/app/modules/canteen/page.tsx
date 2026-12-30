"use client";

import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  ListChecks,
  Minus,
  Plus,
  Send,
  Settings2,
  UtensilsCrossed,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { Alert, EmptyState, PageHeader } from "@/components/ui/misc";
import { canCancelCanteenOrder, nextCanteenStatus } from "@/lib/domain/modules";
import {
  CANTEEN_CATEGORIES,
  type CanteenCategory,
  type CanteenMenuItem,
  type CanteenOrderStatus,
} from "@/lib/domain/types";
import { availableMenu, pendingCanteenOrders } from "@/lib/domain/patterns";
import { formatSmartDateTime } from "@/lib/domain/time";
import {
  canteenCategoryLabel,
  canteenStatusLabel,
  errorMessageKey,
} from "@/i18n";
import { isManagerRole } from "@/lib/ui-helpers";

const MAX_QTY = 20;

const STATUS_TONE: Record<CanteenOrderStatus, BadgeTone> = {
  placed: "info",
  preparing: "warning",
  ready: "brand",
  completed: "success",
  cancelled: "neutral",
};

export default function CanteenPage() {
  const { db, profile, t, lang, perform } = useApp();
  const now = useNow(60_000);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [orderError, setOrderError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ code: string; total: number } | null>(null);

  const [ordersError, setOrdersError] = useState<string | null>(null);

  const [menuName, setMenuName] = useState("");
  const [menuCategory, setMenuCategory] = useState<CanteenCategory>("snacks");
  const [menuPrice, setMenuPrice] = useState("");
  const [menuVeg, setMenuVeg] = useState(true);
  const [menuError, setMenuError] = useState<string | null>(null);

  if (!db || !profile) return null;
  const tz = db.institution.timezone;
  const manager = isManagerRole(profile.role);
  const menu = availableMenu(db.canteenMenu);
  const managerOrders = pendingCanteenOrders(db.canteenOrders);
  const myOrders = db.canteenOrders
    .filter((o) => o.orderedBy === profile.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const menuByCategory = [...db.canteenMenu].sort(
    (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
  );

  const setQty = (menuItemId: string, quantity: number) => {
    setCart((prev) => {
      const next = { ...prev };
      if (quantity <= 0) delete next[menuItemId];
      else next[menuItemId] = Math.min(MAX_QTY, quantity);
      return next;
    });
  };

  const cartEntries = Object.entries(cart)
    .map(([menuItemId, quantity]) => {
      const item = db.canteenMenu.find((m) => m.id === menuItemId);
      return item && quantity > 0 ? { item, quantity } : null;
    })
    .filter((entry): entry is { item: CanteenMenuItem; quantity: number } => entry !== null);
  const cartCount = cartEntries.reduce((sum, entry) => sum + entry.quantity, 0);
  const cartTotal = cartEntries.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);

  const placeOrder = (e: FormEvent) => {
    e.preventDefault();
    setOrderError(null);
    setSuccess(null);
    if (cartEntries.length === 0) {
      setOrderError(t("canteen.cartEmpty"));
      return;
    }
    const res = perform(
      {
        type: "canteen.placeOrder",
        input: {
          items: cartEntries.map((entry) => ({ menuItemId: entry.item.id, quantity: entry.quantity })),
          note,
        },
      },
      { suppressError: true },
    );
    if (!res.ok) {
      setOrderError(t(errorMessageKey(res.error.code)));
      return;
    }
    const created = res.db.canteenOrders.at(-1);
    setCart({});
    setNote("");
    if (created) setSuccess({ code: created.code, total: created.total });
  };

  const cancelOrder = (orderId: string) => {
    setOrdersError(null);
    const res = perform(
      { type: "canteen.updateOrderStatus", orderId, status: "cancelled" },
      { success: t("canteen.orderCancelled"), suppressError: true },
    );
    if (!res.ok) setOrdersError(t(errorMessageKey(res.error.code)));
  };

  const advanceOrder = (
    orderId: string,
    status: "preparing" | "ready" | "completed" | "cancelled",
  ) => {
    setOrdersError(null);
    const res = perform(
      { type: "canteen.updateOrderStatus", orderId, status },
      { success: t("canteen.orderUpdated"), suppressError: true },
    );
    if (!res.ok) setOrdersError(t(errorMessageKey(res.error.code)));
  };

  const toggleMenuAvailability = (menuItemId: string, available: boolean) => {
    setMenuError(null);
    const res = perform(
      { type: "canteen.setMenuItemAvailability", menuItemId, available },
      { success: t("canteen.availabilityUpdated"), suppressError: true },
    );
    if (!res.ok) setMenuError(t(errorMessageKey(res.error.code)));
  };

  const saveMenuItem = (e: FormEvent) => {
    e.preventDefault();
    setMenuError(null);
    const res = perform(
      {
        type: "canteen.saveMenuItem",
        input: {
          name: menuName,
          category: menuCategory,
          price: Number(menuPrice),
          vegetarian: menuVeg,
        },
      },
      { success: t("canteen.itemSaved"), suppressError: true },
    );
    if (!res.ok) {
      setMenuError(t(errorMessageKey(res.error.code)));
      return;
    }
    setMenuName("");
    setMenuPrice("");
    setMenuVeg(true);
  };

  return (
    <div className="space-y-6" data-testid="canteen-page">
      <PageHeader title={t("canteen.title")} description={t("canteen.subtitle")} />

      {success ? (
        <Alert tone="success" icon={CheckCircle2} role="status" data-testid="canteen-order-success">
          {t("canteen.orderSuccess", { code: success.code, total: success.total })}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <section className="min-w-0 space-y-3" aria-label={t("canteen.menu")}>
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
              <UtensilsCrossed className="size-5 text-brand" aria-hidden="true" />
              {t("canteen.menu")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("canteen.menuHint")}</p>
          </div>
          {menu.length === 0 ? (
            <EmptyState icon={UtensilsCrossed} title={t("canteen.menuEmpty")} />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {menu.map((item) => {
                const qty = cart[item.id] ?? 0;
                return (
                  <li
                    key={item.id}
                    data-testid={`canteen-item-${item.id}`}
                    className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words font-semibold leading-snug text-foreground">{item.name}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <Badge tone="neutral">{canteenCategoryLabel(item.category, t)}</Badge>
                          <Badge tone={item.vegetarian ? "success" : "danger"}>
                            {item.vegetarian ? t("canteen.veg") : t("canteen.nonVeg")}
                          </Badge>
                        </div>
                      </div>
                      <span className="tabular shrink-0 text-base font-bold text-foreground">
                        {t("canteen.price", { price: item.price })}
                      </span>
                    </div>
                    <div className="mt-auto flex items-center justify-end gap-2">
                      {qty === 0 ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          data-testid={`canteen-add-${item.id}`}
                          onClick={() => setQty(item.id, 1)}
                        >
                          <Plus aria-hidden="true" /> {t("canteen.add")}
                        </Button>
                      ) : (
                        <div
                          role="group"
                          aria-label={t("canteen.quantityFor", { name: item.name })}
                          className="flex items-center gap-2"
                        >
                          <Button
                            type="button"
                            variant="secondary"
                            size="icon"
                            data-testid={`canteen-qty-minus-${item.id}`}
                            aria-label={t("canteen.decreaseFor", { name: item.name })}
                            onClick={() => setQty(item.id, qty - 1)}
                          >
                            <Minus aria-hidden="true" />
                          </Button>
                          <span
                            className="tabular w-6 text-center text-base font-bold text-foreground"
                            data-testid={`canteen-qty-${item.id}`}
                          >
                            {qty}
                          </span>
                          <Button
                            type="button"
                            variant="secondary"
                            size="icon"
                            data-testid={`canteen-qty-plus-${item.id}`}
                            aria-label={t("canteen.increaseFor", { name: item.name })}
                            disabled={qty >= MAX_QTY}
                            onClick={() => setQty(item.id, qty + 1)}
                          >
                            <Plus aria-hidden="true" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="min-w-0">
          <form onSubmit={placeOrder} noValidate>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ListChecks className="size-4 text-brand" aria-hidden="true" />
                  {t("canteen.cart")}
                </CardTitle>
                <Badge tone={cartCount > 0 ? "brand" : "neutral"}>{cartCount}</Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                {cartEntries.length === 0 ? (
                  <p className="text-sm text-muted-foreground" data-testid="canteen-cart-empty">
                    {t("canteen.cartEmpty")}
                  </p>
                ) : (
                  <ul className="space-y-2" data-testid="canteen-cart-lines">
                    {cartEntries.map(({ item, quantity }) => (
                      <li key={item.id} className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="min-w-0 break-words text-foreground">
                          {t("canteen.itemLine", { quantity, name: item.name })}
                        </span>
                        <span className="tabular shrink-0 font-semibold text-foreground">
                          ₹{item.price * quantity}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex items-baseline justify-between gap-2 border-t border-border pt-3">
                  <span className="text-sm font-semibold text-foreground">{t("canteen.cartTotal")}</span>
                  <span className="tabular text-lg font-bold text-foreground" data-testid="canteen-cart-total">
                    ₹{cartTotal}
                  </span>
                </div>

                <TextAreaField
                  id="canteen-note"
                  label={t("canteen.note")}
                  placeholder={t("canteen.notePlaceholder")}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={300}
                  rows={2}
                  data-testid="canteen-note"
                />

                {orderError ? (
                  <Alert tone="danger" role="alert" data-testid="canteen-error">
                    {orderError}
                  </Alert>
                ) : null}

                <Button type="submit" variant="primary" size="lg" className="w-full" data-testid="canteen-place-order">
                  <Send aria-hidden="true" /> {t("canteen.placeOrder")}
                </Button>
              </CardContent>
            </Card>
          </form>
        </aside>
      </div>

      <section className="min-w-0 space-y-3" aria-label={t("canteen.myOrders")} data-testid="canteen-my-orders">
        <h2 className="font-display text-lg font-semibold text-foreground">{t("canteen.myOrders")}</h2>
        {myOrders.length === 0 ? (
          <EmptyState icon={UtensilsCrossed} title={t("canteen.noOrders")} />
        ) : (
          <Card>
            <CardContent className="p-0">
              <ul className="divide-y divide-border">
                {myOrders.map((o) => (
                  <li key={o.id} className="space-y-2 px-4 py-3.5 sm:px-5" data-testid={`canteen-my-order-${o.id}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-foreground">{o.code}</span>
                        <Badge tone={STATUS_TONE[o.status]}>{canteenStatusLabel(o.status, t)}</Badge>
                      </div>
                      <span className="tabular text-sm font-bold text-foreground">₹{o.total}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-foreground">
                      {o.lines.map((line) => t("canteen.itemLine", { quantity: line.quantity, name: line.name })).join(" · ")}
                    </p>
                    {o.note ? <p className="text-xs text-muted-foreground">{o.note}</p> : null}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {formatSmartDateTime(o.createdAt, now, tz, lang)}
                      </span>
                      {canCancelCanteenOrder(o.status) ? (
                        <Button
                          type="button"
                          variant="ghostDanger"
                          size="sm"
                          data-testid={`canteen-my-cancel-${o.id}`}
                          onClick={() => cancelOrder(o.id)}
                        >
                          {t("canteen.cancelMyOrder")}
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </section>

      {manager ? (
        <div className="space-y-6" data-testid="canteen-manager">
          <section className="min-w-0 space-y-3" aria-label={t("canteen.managerOrders")} data-testid="canteen-manager-orders">
            <div>
              <h2 className="font-display text-lg font-semibold text-foreground">{t("canteen.managerOrders")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t("canteen.managerHint")}</p>
            </div>
            {ordersError ? (
              <Alert tone="danger" role="alert" data-testid="canteen-manager-error">
                {ordersError}
              </Alert>
            ) : null}
            {managerOrders.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border bg-surface px-4 py-5 text-sm text-muted-foreground">
                {t("canteen.noManagerOrders")}
              </p>
            ) : (
              <ul className="space-y-3">
                {managerOrders.map((o) => {
                  const next = nextCanteenStatus(o.status) as
                    | "preparing"
                    | "ready"
                    | "completed"
                    | "cancelled"
                    | null;
                  const orderedByName = db.profiles.find((p) => p.id === o.orderedBy)?.fullName ?? "—";
                  return (
                    <li
                      key={o.id}
                      data-testid={`canteen-live-order-${o.id}`}
                      className="rounded-2xl border border-border bg-surface p-4 shadow-card"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-foreground">{o.code}</span>
                          <Badge tone={STATUS_TONE[o.status]}>{canteenStatusLabel(o.status, t)}</Badge>
                        </div>
                        <span className="tabular text-sm font-bold text-foreground">₹{o.total}</span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t("canteen.placedBy", { name: orderedByName })} ·{" "}
                        {formatSmartDateTime(o.createdAt, now, tz, lang)}
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-foreground">
                        {o.lines
                          .map((line) => t("canteen.itemLine", { quantity: line.quantity, name: line.name }))
                          .join(" · ")}
                      </p>
                      {o.note ? <p className="mt-1 text-xs text-muted-foreground">{o.note}</p> : null}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {next ? (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            data-testid={`canteen-advance-${o.id}`}
                            onClick={() => advanceOrder(o.id, next)}
                          >
                            {t("canteen.advanceTo", { status: canteenStatusLabel(next, t) })}
                          </Button>
                        ) : null}
                        {canCancelCanteenOrder(o.status) ? (
                          <Button
                            type="button"
                            variant="ghostDanger"
                            size="sm"
                            data-testid={`canteen-cancel-${o.id}`}
                            onClick={() => cancelOrder(o.id)}
                          >
                            {t("canteen.cancelOrder")}
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="min-w-0 space-y-3" aria-label={t("canteen.menuEditor")} data-testid="canteen-menu-editor">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
                <Settings2 className="size-5 text-brand" aria-hidden="true" />
                {t("canteen.menuEditor")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{t("canteen.menuEditorHint")}</p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{t("canteen.saveItem")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={saveMenuItem} className="space-y-3" noValidate>
                    <TextField
                      id="canteen-menu-name"
                      label={t("canteen.itemName")}
                      value={menuName}
                      onChange={(e) => setMenuName(e.target.value)}
                      maxLength={80}
                      required
                      data-testid="canteen-menu-name"
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <SelectField
                        id="canteen-menu-category"
                        label={t("canteen.category")}
                        value={menuCategory}
                        onChange={(e) => setMenuCategory(e.target.value as CanteenCategory)}
                        data-testid="canteen-menu-category"
                      >
                        {CANTEEN_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {canteenCategoryLabel(cat, t)}
                          </option>
                        ))}
                      </SelectField>
                      <TextField
                        id="canteen-menu-price"
                        label={t("canteen.itemPrice")}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={5000}
                        step={1}
                        value={menuPrice}
                        onChange={(e) => setMenuPrice(e.target.value)}
                        required
                        data-testid="canteen-menu-price"
                      />
                    </div>
                    <label htmlFor="canteen-menu-veg" className="flex min-h-11 items-center gap-2.5 text-sm font-semibold text-foreground">
                      <input
                        id="canteen-menu-veg"
                        type="checkbox"
                        checked={menuVeg}
                        onChange={(e) => setMenuVeg(e.target.checked)}
                        data-testid="canteen-menu-veg"
                        className="size-5 accent-[var(--color-brand)]"
                      />
                      {t("canteen.vegetarian")}
                    </label>
                    {menuError ? (
                      <Alert tone="danger" role="alert" data-testid="canteen-menu-error">
                        {menuError}
                      </Alert>
                    ) : null}
                    <Button type="submit" variant="primary" size="md" data-testid="canteen-menu-save">
                      <Plus aria-hidden="true" /> {t("canteen.saveItem")}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-0">
                  <ul className="divide-y divide-border">
                    {menuByCategory.map((item) => (
                      <li
                        key={item.id}
                        data-testid={`canteen-menu-item-${item.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold text-foreground">{item.name}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span>{canteenCategoryLabel(item.category, t)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular">₹{item.price}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.vegetarian ? t("canteen.veg") : t("canteen.nonVeg")}</span>
                            {!item.available ? (
                              <Badge tone="neutral">{t("canteen.unavailable")}</Badge>
                            ) : null}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          data-testid={`canteen-toggle-${item.id}`}
                          onClick={() => toggleMenuAvailability(item.id, !item.available)}
                        >
                          {item.available ? t("canteen.markUnavailable") : t("canteen.markAvailable")}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
