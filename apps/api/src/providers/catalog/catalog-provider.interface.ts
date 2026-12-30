import type {
  BodyType,
  CatalogProviderName,
  FuelType,
  Transmission,
} from "@repo/shared";

export interface ExternalBrandRecord {
  externalId: string;
  name: string;
}

export interface ExternalModelRecord {
  externalId: string;
  name: string;
}

export interface ExternalTrimRecord {
  externalId: string;
  name: string;
  defaultFuelType: FuelType | null;
  defaultTransmission: Transmission | null;
  defaultBodyType: BodyType | null;
  yearFrom: number | null;
  yearTo: number | null;
}

export interface VehicleCatalogProvider {
  readonly name: CatalogProviderName;
  readonly label: string;
  readonly description: string;
  readonly supportsTrims: boolean;
  readonly supportsSpecs: boolean;
  isConfigured(): boolean;
  fetchBrands(): Promise<ExternalBrandRecord[]>;
  fetchModels(params: {
    brandName: string;
    externalBrandId?: string | null;
  }): Promise<ExternalModelRecord[]>;
  fetchTrims(params: {
    brandName: string;
    modelName: string;
    externalModelId?: string | null;
    year?: number;
  }): Promise<ExternalTrimRecord[]>;
}
