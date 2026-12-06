# Design Document

## Overview

This document describes the design for implementing server-side pagination on the cases list page. The goal is to improve performance and user experience when the database contains many cases.

## Architecture

### System Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                         Cases List Page                         │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  Filters (search, stage, bank, branch, engineer, maker, │   │
│  │  checker) + Pagination Controls (page size, navigation) │   │
│  └─────────────────────────────────────────────────────────┘   │
│                             │                                   │
│                             ▼                                   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    React Query Cache                    │   │
│  │  Stores paginated results with metadata                 │   │
│  └─────────────────────────────────────────────────────────┘   │
│                             │                                   │
│                             ▼                                   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              api_listCasesPaginated() API               │   │
│  │  Applies filters and returns: data, totalCount, pages   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                             │                                   │
│                             ▼                                   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              Neon Postgres Database (Neon)              │   │
│  │  SELECT * FROM cases WHERE ... LIMIT 10 OFFSET 0        │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### Key Components

| Component | Responsibility |
|-----------|----------------|
| `cases.index.tsx` | Main page component, pagination state management |
| `PaginationControls` (new) | UI controls for pagination |
| `api_listCasesPaginated()` (new) | API function for paginated data |
| `react-query` | Data caching and refetching |

## Components and Interfaces

### New Components

#### PaginationControls

Location: `src/components/app/PaginationControls.tsx`

```typescript
interface PaginationControlsProps {
  currentPage: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  onPrevious: () => void;
  onNext: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}
```

Features:
- Page number buttons with ellipsis for large page counts
- Previous/Next buttons with disabled states
- Page size selector (10, 25, 50, 100)
- Total count display (e.g., "Showing 1-10 of 150")
- Mobile-responsive layout

### Modified Components

#### cases.index.tsx

Changes:
1. Import `PaginationControls` component
2. Add pagination state: `currentPage`, `pageSize`
3. Parse pagination from URL query parameters
4. Replace `api_listCases()` with `api_listCasesPaginated(limit, offset)`
5. Add pagination controls at bottom of card content
6. Reset to page 1 when filters change

## Data Models

### PaginatedResult

```typescript
export interface PaginatedResult<T> {
  data: T[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
  totalPages: number;
}
```

### Pagination Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | number | 1 | Current page (1-indexed) |
| `pageSize` | number | 10 | Number of items per page |

### Filter Query Parameters (existing, extended for server-side)

| Parameter | Type | Description |
|-----------|------|-------------|
| `search` | string | Text search across case fields |
| `stage` | string | Filter by case stage |
| `bankId` | string | Filter by bank |
| `branchId` | string | Filter by branch |
| `assignedEngineerId` | string | Filter by site engineer |
| `assignedMakerId` | string | Filter by maker |
| `assignedByCheckerId` | string | Filter by checker |

## API Changes

### New API Function

Location: `src/server/api.server.ts`

```typescript
export interface PaginatedResult<T> {
  data: T[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
  totalPages: number;
}

export async function api_listCasesPaginated(
  limit: number,
  offset: number,
  filters?: {
    search?: string;
    stage?: string;
    bankId?: string;
    branchId?: string;
    assignedEngineerId?: string;
    assignedMakerId?: string;
    assignedByCheckerId?: string;
  }
): Promise<PaginatedResult<ValuationCase>> {
  // Implementation details in design document
}
```

### Updated Functions

#### api_listCases (optional)

For backward compatibility with other components that need all cases:

```typescript
export async function api_listCases(): Promise<ValuationCase[]> {
  // Keep existing implementation for non-paginated usage
  // Or delegate to paginated version with large limit
  const result = await api_listCasesPaginated(10000, 0);
  return result.data;
}
```

## Data Flow

### Filter + Pagination Interaction

1. User changes filter → Reset to page 1 → Fetch new data
2. User navigates pages → Keep filters → Fetch same filter set
3. User changes page size → Reset to page 1 → Fetch new data

### URL State

```
/cases?page=2&pageSize=25&search=test&stage=CREATED&bankId=...
```

### React Query Cache Key

```typescript
[
  "cases",
  "paginated",
  currentPage,
  pageSize,
  search,
  stage,
  bankId,
  branchId,
  assignedEngineerId,
  assignedMakerId,
  assignedByCheckerId,
]
```

## Error Handling

### API Error

Display error state with retry option:
```typescript
{isError ? (
  <div className="text-center py-8">
    <p className="text-destructive">Failed to load cases</p>
    <Button onClick={() => queryClient.refetchQueries({ queryKey: ["cases"] })}>
      Retry
    </Button>
  </div>
) : (
  /* Content */
)}
```

### Invalid Page Number

Redirect to valid page:
- Page 0 or negative → Redirect to page 1
- Page beyond totalPages → Redirect to last valid page

## Testing Strategy

### Unit Tests

1. `PaginationControls` component rendering
2. Page number generation with ellipsis
3. Disabled state for Previous/Next buttons

### Integration Tests

1. Filter + pagination interaction
2. URL query parameter synchronization
3. React Query caching behavior

### E2E Tests

1. Navigate between pages
2. Change page size
3. Apply filters and verify pagination resets
4. Mobile responsiveness

### Manual Testing

1. Test with small, medium, and large datasets
2. Verify filter + pagination interaction
3. Test mobile responsiveness
4. Performance benchmarking