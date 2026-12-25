import { api } from "./api";

export type SampleProduct = {
  id: string;
  companyId: string;
  name: string;
  unitType: string;
  isGift: boolean;
  createdAt: string;
};

export type SampleIssue = {
  id: string;
  productId: string;
  userId: string;
  quantity: number;
  issuedAt: string;
  product?: SampleProduct;
  user?: { id: string; name: string };
};

export type SampleBalanceRow = {
  issueId: string;
  product: SampleProduct;
  issued: number;
  distributed: number;
  remaining: number;
  issuedAt: string;
};

export type SampleProductInput = {
  name: string;
  unitType?: string;
  isGift?: boolean;
};

export type SampleIssueInput = {
  productId: string;
  userId: string;
  quantity: number;
};

export type SampleDistributionInput = {
  sampleIssueId: string;
  visitId?: string;
  quantity: number;
  actionLat?: number;
  actionLng?: number;
};

export type SamplesReportRepRow = {
  userId: string;
  userName: string;
  total: number;
  byProduct: Array<{
    productId: string;
    productName: string;
    unitType: string;
    isGift: boolean;
    quantity: number;
  }>;
};

export type SamplesReportProductRow = {
  productId: string;
  productName: string;
  unitType: string;
  isGift: boolean;
  total: number;
  byRep: Array<{ userId: string; userName: string; quantity: number }>;
};

export type SamplesReport = {
  month: string;
  grandTotal: number;
  distributionCount: number;
  byRep: SamplesReportRepRow[];
  byProduct: SamplesReportProductRow[];
};

export const samplesApi = {
  products: () => api.get<{ products: SampleProduct[] }>("/api/samples/products"),
  createProduct: (input: SampleProductInput) =>
    api.post<{ product: SampleProduct }>("/api/samples/products", input),
  issues: (userId?: string) =>
    api.get<{ issues: SampleIssue[] }>(
      `/api/samples/issues${userId ? `?userId=${userId}` : ""}`,
    ),
  issue: (input: SampleIssueInput) =>
    api.post<{ issue: SampleIssue }>("/api/samples/issues", input),
  balance: () => api.get<{ balance: SampleBalanceRow[] }>("/api/samples/balance"),
  distribute: (input: SampleDistributionInput) =>
    api.post<{ distribution: unknown }>("/api/samples/distributions", input),
  report: (month: string) =>
    api.get<SamplesReport>(`/api/samples/report?month=${encodeURIComponent(month)}`),
};
