import { api } from "./api";

export type SampleComplianceRow = {
  id: string;
  distributedAt: string;
  quantity: number;
  repName: string;
  repId: string;
  productName: string;
  doctorName: string | null;
  hasSlip: boolean;
  slipKey: string | null;
};

export type SampleComplianceReport = {
  month: string;
  total: number;
  compliant: number;
  missing: number;
  compliancePct: number | null;
  rows: SampleComplianceRow[];
};

export type OutOfAreaRow = {
  id: string;
  repId: string;
  repName: string;
  hq: string;
  date: string;
  punchInAt: string;
  distanceKm: number;
  radiusKm: number;
  lat: number;
  lng: number;
};

export type OutOfAreaReport = {
  month: string;
  totalChecked: number;
  flagged: number;
  flaggedReps: number;
  rows: OutOfAreaRow[];
};

export const complianceApi = {
  samples: (month: string) =>
    api.get<SampleComplianceReport>(
      `/api/compliance/samples?month=${encodeURIComponent(month)}`,
    ),
  outOfArea: (month: string) =>
    api.get<OutOfAreaReport>(
      `/api/compliance/out-of-area?month=${encodeURIComponent(month)}`,
    ),
};
