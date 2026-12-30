import type { z } from "zod";
import type {
  healthResponseSchema,
  paginationQuerySchema,
  serviceStatusSchema,
} from "../schemas/index.js";

export type ServiceStatus = z.infer<typeof serviceStatusSchema>;
export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface ApiResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
