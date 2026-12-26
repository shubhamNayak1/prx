import { api } from "./api";

export type Role = "ADMIN" | "SENIOR_MANAGER" | "REGIONAL_MANAGER" | "FIELD_PERSON";

export type User = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  grade: string | null;
  employeeCode: string | null;
  isActive: boolean;
  managerId: string | null;
  manager: { id: string; name: string } | null;
  createdAt: string;
};

export type CreateUserInput = {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role: Role;
  grade?: string;
  employeeCode?: string;
  managerId?: string | null;
};

export type UpdateUserInput = Partial<CreateUserInput> & {
  isActive?: boolean;
};

export const usersApi = {
  list: () => api.get<{ users: User[] }>("/api/users"),
  create: (input: CreateUserInput) =>
    api.post<{ user: Pick<User, "id" | "name" | "email" | "role"> }>("/api/users", input),
  update: (id: string, input: UpdateUserInput) =>
    api.patch<{ user: Pick<User, "id" | "name" | "email" | "role" | "isActive" | "managerId"> }>(
      `/api/users/${id}`,
      input,
    ),
  deactivate: (id: string) => api.del<void>(`/api/users/${id}`),
  bulkImport: (rows: BulkImportRow[]) =>
    api.post<BulkImportResult>("/api/users/bulk-import", { rows }),
};

export type BulkImportRow = {
  name: string;
  email: string;
  password: string;
  role: Role;
  phone?: string;
  employeeCode?: string;
  grade?: string;
  managerEmail?: string;
  territory?: string;
};

export type BulkImportResult = {
  created: number;
  skipped: number;
  total: number;
  errors: Array<{ email: string; error: string }>;
};

/** Mirrors backend src/lib/roles.ts#canReportTo so the UI greys out invalid options. */
export function canReportTo(child: Role, parent: Role): boolean {
  if (parent === "FIELD_PERSON") return false;
  if (child === "ADMIN") return false;
  if (child === "SENIOR_MANAGER") return parent === "ADMIN";
  if (child === "REGIONAL_MANAGER") return parent === "ADMIN" || parent === "SENIOR_MANAGER";
  if (child === "FIELD_PERSON") {
    return parent === "ADMIN" || parent === "SENIOR_MANAGER" || parent === "REGIONAL_MANAGER";
  }
  return false;
}

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  SENIOR_MANAGER: "Senior Manager",
  REGIONAL_MANAGER: "Regional Manager",
  FIELD_PERSON: "Field Person",
};

export const ROLE_SHORT: Record<Role, string> = {
  ADMIN: "Admin",
  SENIOR_MANAGER: "SM",
  REGIONAL_MANAGER: "RM",
  FIELD_PERSON: "MR",
};

/** Order used for grouping lists and tree roots. */
export const ROLE_ORDER: Role[] = ["ADMIN", "SENIOR_MANAGER", "REGIONAL_MANAGER", "FIELD_PERSON"];
