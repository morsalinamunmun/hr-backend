export type SalesCompany = "logistics" | "software";

export interface ISalesRecord {
  company: SalesCompany;
  date: string;
  customer: string;
  serviceType?: string;
  vehicleCount?: number;
  laborCount?: number;
  equipmentCount?: number;
  offer?: number;
  costing?: number;
  amount?: number;
  sourceSheet?: string;
  sourceKey?: string;
}

export interface ISalesRecordQuery {
  company?: SalesCompany;
  customer?: string;
  fromDate?: string;
  toDate?: string;
}
