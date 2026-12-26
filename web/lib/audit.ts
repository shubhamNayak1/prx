import { api } from "./api";

export type AuditAction =
  | "CREATE" | "UPDATE" | "DELETE" | "APPROVE" | "REJECT" | "LOGIN" | "LOGOUT";

export type AuditRow = {
  id: string;
  actorId: string | null;
  actorName: string | null;
  action: AuditAction;
  entity: string;
  entityId: string | null;
  entityLabel: string | null;
  meta: unknown;
  at: string;
};

export type AuditResponse = {
  rows: AuditRow[];
  entities: Array<{ entity: string; count: number }>;
  actions: AuditAction[];
};

export const auditApi = {
  list: (q: {
    entity?: string;
    action?: AuditAction;
    from?: string;
    to?: string;
    limit?: number;
  } = {}) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    }
    return api.get<AuditResponse>(`/api/audit?${qs.toString()}`);
  },
};
