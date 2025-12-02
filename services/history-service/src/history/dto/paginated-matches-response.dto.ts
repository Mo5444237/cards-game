export class PaginatedMatchesResponseDto<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
