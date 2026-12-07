export interface PaginatedResponse<T> {
    data: T[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}
export interface PaginationQuery {
    page?: number | string;
    limit?: number | string;
}
export interface PaginationParams {
    page: number;
    limit: number;
    from: number;
    to: number;
}
export interface ApiResponse<T> {
    data: T;
    message: string;
    success: boolean;
}
/** Structured error response shared by the API and web client. */
export type ApiError = import('./errors').ApiErrorResponse;
export interface BondSearchQuery {
    tokenId?: string;
    bondId?: string;
    issuerPartyId?: string;
    ownerId?: string;
    status?: string;
}
