"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError } from "@/lib/api";
import {
  SampleBalanceRow,
  SampleIssue,
  SampleProduct,
  samplesApi,
} from "@/lib/samples";
import { User, usersApi } from "@/lib/users";
import { NewProductSheet } from "./NewProductSheet";
import { EditProductSheet } from "./EditProductSheet";
import { IssueStockSheet } from "./IssueStockSheet";
import { EditIssueSheet } from "./EditIssueSheet";

type Tab = "balance" | "catalog" | "issue";

export default function SamplesPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [tab, setTab] = useState<Tab>("balance");
  const [balance, setBalance] = useState<SampleBalanceRow[]>([]);
  const [products, setProducts] = useState<SampleProduct[]>([]);
  const [issues, setIssues] = useState<SampleIssue[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [productSheet, setProductSheet] = useState(false);
  const [editProduct, setEditProduct] = useState<SampleProduct | null>(null);
  const [issueSheet, setIssueSheet] = useState(false);
  const [editIssue, setEditIssue] = useState<SampleIssue | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    setMe(u);
    // Default tab matches role: FP → own balance, managers → catalog.
    setTab(u.role === "FIELD_PERSON" ? "balance" : "catalog");
  }, [router]);

  const reload = useCallback(async () => {
    if (!me) return;
    setLoading(true); setErr(null);
    try {
      const includeRetired = me.role === "ADMIN";
      const promises: Promise<unknown>[] = [
        samplesApi.products({ includeRetired }).then((r) => setProducts(r.products)),
      ];
      if (me.role === "FIELD_PERSON") {
        promises.push(samplesApi.balance().then((r) => setBalance(r.balance)));
      } else {
        promises.push(usersApi.list().then(({ users }) =>
          setUsers(users.filter((u) => u.isActive && u.role === "FIELD_PERSON")),
        ));
        promises.push(samplesApi.issues().then((r) => setIssues(r.issues)));
      }
      await Promise.all(promises);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [me]);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const tabs: Tab[] = me?.role === "FIELD_PERSON"
    ? ["balance"]
    : me?.role === "ADMIN"
      ? ["catalog", "issue"]
      : ["issue"]; // SM/RM can only issue; catalog mgmt is admin-only

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Samples"
          subtitle={subtitleFor(me.role, balance, products)}
          trailing={
            me.role === "FIELD_PERSON" ? (
              <button
                onClick={() => router.push("/home")}
                className="text-xs text-[color:var(--primary)] font-medium"
              >
                Home
              </button>
            ) : (
              <button
                onClick={() => router.push("/samples/report")}
                className="text-xs text-[color:var(--primary)] font-medium"
              >
                Report
              </button>
            )
          }
        />
      }
      bottomNav={<BottomNav items={navFor(me.role)} />}
    >
      <div className="p-4 flex flex-col gap-3 pb-28">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {tabs.length > 1 && (
          <div className="flex gap-2 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className="h-9 px-4 rounded-full text-sm font-medium shrink-0"
                style={tab === t ? {
                  background: "var(--primary)", color: "var(--on-primary)",
                } : {
                  background: "var(--surface-variant)", color: "var(--on-surface-variant)",
                }}
              >
                {tabLabel(t)}
              </button>
            ))}
          </div>
        )}

        {loading && !products.length ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : tab === "balance" ? (
          <BalanceTab balance={balance} />
        ) : tab === "catalog" ? (
          <CatalogTab
            products={products}
            canEdit={me.role === "ADMIN"}
            onEdit={setEditProduct}
          />
        ) : (
          <IssueTab
            issuedProducts={products.filter((p) => p.isActive)}
            reps={users}
            issues={issues}
            canEdit={me.role === "ADMIN"}
            onIssueClick={() => setIssueSheet(true)}
            onEdit={setEditIssue}
          />
        )}
      </div>

      {me.role === "ADMIN" && tab === "catalog" && (
        <button
          onClick={() => setProductSheet(true)}
          className="fixed bottom-24 right-5 h-14 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium text-sm shadow-lg px-5"
        >
          + Add product
        </button>
      )}

      {me.role !== "FIELD_PERSON" && tab === "issue" && (
        <button
          onClick={() => setIssueSheet(true)}
          className="fixed bottom-24 right-5 h-14 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium text-sm shadow-lg px-5"
        >
          + Issue stock
        </button>
      )}

      {productSheet && (
        <NewProductSheet
          onClose={() => setProductSheet(false)}
          onSaved={() => { setProductSheet(false); reload(); }}
        />
      )}
      {editProduct && (
        <EditProductSheet
          product={editProduct}
          onClose={() => setEditProduct(null)}
          onSaved={() => { setEditProduct(null); reload(); }}
        />
      )}
      {issueSheet && (
        <IssueStockSheet
          products={products.filter((p) => p.isActive)}
          reps={users}
          onClose={() => setIssueSheet(false)}
          onSaved={() => { setIssueSheet(false); reload(); }}
        />
      )}
      {editIssue && (
        <EditIssueSheet
          issue={editIssue}
          onClose={() => setEditIssue(null)}
          onSaved={() => { setEditIssue(null); reload(); }}
        />
      )}
    </PhoneShell>
  );
}

function BalanceTab({ balance }: { balance: SampleBalanceRow[] }) {
  if (balance.length === 0) {
    return (
      <div className="rounded-2xl bg-[color:var(--surface)] p-6 text-center text-sm text-[color:var(--on-surface-variant)]">
        No samples issued to you yet.<br />
        Your manager issues stock and it shows up here.
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {balance.map((b) => (
        <li
          key={b.issueId}
          className="rounded-2xl bg-[color:var(--surface)] shadow-sm px-4 py-3"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-xs font-semibold flex items-center justify-center shrink-0">
              {b.product.isGift ? "GFT" : "SMP"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold truncate">{b.product.name}</p>
              <p className="text-[11px] text-[color:var(--on-surface-variant)]">
                Issued {new Date(b.issuedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                {" · "}{b.product.unitType}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-base font-bold tabular-nums">{b.remaining}</p>
              <p className="text-[10px] text-[color:var(--on-surface-variant)]">
                of {b.issued}
              </p>
            </div>
          </div>
          <div className="mt-2 h-1.5 bg-[color:var(--surface-variant)] rounded-full overflow-hidden">
            <div
              className="h-full bg-[color:var(--primary)]"
              style={{ width: `${(b.remaining / Math.max(1, b.issued)) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function CatalogTab({ products, canEdit, onEdit }: {
  products: SampleProduct[];
  canEdit: boolean;
  onEdit: (p: SampleProduct) => void;
}) {
  if (products.length === 0) {
    return (
      <div className="rounded-2xl bg-[color:var(--surface)] p-6 text-center text-sm text-[color:var(--on-surface-variant)]">
        No products yet.
        {canEdit && <><br />Tap <strong>+ Add product</strong> to seed the catalog.</>}
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {products.map((p) => {
        const row = (
          <div className="rounded-2xl bg-[color:var(--surface)] shadow-sm px-4 py-3 flex items-center gap-3 w-full">
            <div className="w-10 h-10 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-xs font-semibold flex items-center justify-center shrink-0">
              {p.isGift ? "GFT" : "SMP"}
            </div>
            <div className="min-w-0 flex-1 text-left">
              <p className={`text-sm font-semibold truncate ${p.isActive ? "" : "line-through text-[color:var(--on-surface-variant)]"}`}>
                {p.name}
              </p>
              <p className="text-[11px] text-[color:var(--on-surface-variant)]">
                {p.unitType}
                {p.isGift ? " · gift item" : ""}
                {!p.isActive ? " · retired" : ""}
              </p>
            </div>
            {canEdit && (
              <span className="text-[color:var(--on-surface-variant)] text-xs">›</span>
            )}
          </div>
        );
        return (
          <li key={p.id}>
            {canEdit ? (
              <button onClick={() => onEdit(p)} className="w-full">{row}</button>
            ) : row}
          </li>
        );
      })}
    </ul>
  );
}

function IssueTab({ issuedProducts, reps, issues, canEdit, onIssueClick, onEdit }: {
  issuedProducts: SampleProduct[];
  reps: User[];
  issues: SampleIssue[];
  canEdit: boolean;
  onIssueClick: () => void;
  onEdit: (i: SampleIssue) => void;
}) {
  const outstanding = issues.filter((i) => (i.remaining ?? i.quantity) > 0);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Outstanding" value={String(outstanding.length)} />
        <Stat label="Products" value={String(issuedProducts.length)} />
        <Stat label="Reps" value={String(reps.length)} />
      </div>
      <button
        onClick={onIssueClick}
        className="h-11 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] text-sm font-semibold"
      >
        + Issue stock
      </button>

      {issues.length === 0 ? (
        <div className="rounded-2xl bg-[color:var(--surface)] p-5 text-center shadow-sm">
          <p className="text-sm font-medium">No stock issued yet</p>
          <p className="text-xs text-[color:var(--on-surface-variant)] mt-1">
            Pick a product and a rep to carry it. The rep will give from this stock on visits.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {issues.map((i) => {
            const dist = i.distributed ?? 0;
            const rem = i.remaining ?? i.quantity - dist;
            const pctGiven = i.quantity > 0 ? Math.round((dist / i.quantity) * 100) : 0;
            const empty = rem === 0;
            const Row = canEdit ? "button" as const : "div" as const;
            return (
              <Row
                key={i.id}
                onClick={canEdit ? () => onEdit(i) : undefined}
                className="text-left bg-[color:var(--surface)] rounded-2xl p-3 shadow-sm flex gap-3 items-center"
                style={{ opacity: empty ? 0.7 : 1 }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold truncate">{i.product?.name ?? "Product"}</p>
                    <p className="text-[11px] text-[color:var(--on-surface-variant)] shrink-0">
                      {new Date(i.issuedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                    </p>
                  </div>
                  <p className="text-xs text-[color:var(--on-surface-variant)]">
                    {i.user?.name ?? "—"} · {dist}/{i.quantity} given ({pctGiven}%)
                  </p>
                  <div className="h-1 bg-[color:var(--surface-variant)] rounded-full mt-1.5 overflow-hidden">
                    <div
                      className="h-full"
                      style={{ width: `${pctGiven}%`, background: empty ? "var(--on-surface-variant)" : "var(--primary)" }}
                    />
                  </div>
                </div>
                {canEdit && (
                  <span className="text-[color:var(--on-surface-variant)] shrink-0">›</span>
                )}
              </Row>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-3 text-center">
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-[10px] uppercase tracking-wide text-[color:var(--on-surface-variant)] mt-0.5">
        {label}
      </p>
    </div>
  );
}

function tabLabel(t: Tab) {
  return t === "balance" ? "My stock" : t === "catalog" ? "Catalog" : "Issue to rep";
}

function subtitleFor(
  role: AuthUser["role"],
  balance: SampleBalanceRow[],
  products: SampleProduct[],
): string {
  if (role === "FIELD_PERSON") {
    const remaining = balance.reduce((s, b) => s + b.remaining, 0);
    const kinds = balance.length;
    return kinds === 0 ? "No stock yet" : `${remaining} units across ${kinds} product${kinds === 1 ? "" : "s"}`;
  }
  const active = products.filter((p) => p.isActive).length;
  const retired = products.length - active;
  const base = `${active} product${active === 1 ? "" : "s"} in catalog`;
  return retired > 0 ? `${base} · ${retired} retired` : base;
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}

function navFor(role: AuthUser["role"]) {
  return navForRole(role);
}
