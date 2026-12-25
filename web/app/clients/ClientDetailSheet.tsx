"use client";

import { useRouter } from "next/navigation";
import { CLIENT_TYPE_LABEL, Client, SEGMENT_LABEL, targetFrequency } from "@/lib/clients";

export function ClientDetailSheet({
  client,
  onClose,
  onEdit,
}: {
  client: Client;
  onClose: () => void;
  onEdit: () => void;
}) {
  const router = useRouter();
  const startVisit = () => {
    router.push(`/visits/new?clientId=${encodeURIComponent(client.id)}`);
  };

  return (
    <div
      className="absolute inset-0 bg-black/40 z-20 flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full bg-[color:var(--surface)] rounded-t-2xl sm:rounded-2xl overflow-hidden flex flex-col max-h-[85%]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-4 pt-4 pb-3 flex items-start gap-3">
          <div className="w-12 h-12 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] flex items-center justify-center font-semibold">
            {client.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="font-semibold truncate">{client.name}</h2>
            <p className="text-xs text-[color:var(--on-surface-variant)]">
              {CLIENT_TYPE_LABEL[client.type]}
              {client.speciality ? ` · ${client.speciality}` : ""}
            </p>
          </div>
        </header>

        <div className="px-4 py-2 flex flex-col gap-2 text-sm overflow-y-auto">
          {(client.segment || client.grade) && (
            <div className="flex gap-2 flex-wrap">
              {client.segment && (
                <span className="text-[11px] uppercase tracking-wide px-2 py-0.5 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)]">
                  {SEGMENT_LABEL[client.segment]}
                </span>
              )}
              {client.grade && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-700 text-white">
                  Grade {client.grade}
                </span>
              )}
              {targetFrequency(client) > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[color:var(--surface-variant,#e5e7eb)] text-[color:var(--on-surface-variant)]">
                  {targetFrequency(client)} calls / month
                </span>
              )}
            </div>
          )}
          {client.phone && <Row k="Phone" v={client.phone} />}
          {client.email && <Row k="Email" v={client.email} />}
          {client.address && <Row k="Address" v={client.address} />}
          {(client.city || client.pincode) && (
            <Row k="City" v={[client.city, client.pincode].filter(Boolean).join(" · ")} />
          )}
          <Row k="Added" v={new Date(client.createdAt).toLocaleDateString()} />
        </div>

        <footer className="px-4 py-3 border-t border-[color:var(--surface-variant)] grid grid-cols-3 gap-2">
          <button
            onClick={onEdit}
            className="h-11 rounded-full border border-[color:var(--primary)] text-[color:var(--primary)] font-medium text-sm"
          >
            Edit
          </button>
          <button
            onClick={startVisit}
            className="h-11 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium text-sm col-span-2"
          >
            Start visit
          </button>
        </footer>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-3 justify-between">
      <dt className="text-[color:var(--on-surface-variant)] shrink-0">{k}</dt>
      <dd className="font-medium text-right break-words">{v}</dd>
    </div>
  );
}
