# Requirements Document

## Introduction

This document specifies the requirements for implementing server-side pagination on the cases list page. The goal is to improve performance and user experience when the database contains many cases.

Currently, the cases list page fetches ALL cases from the database and performs client-side filtering. As the dataset grows, this approach becomes inefficient and slow. Server-side pagination will significantly reduce initial load time and memory usage.

## Requirements

### 1. Pagination Configuration
- **1.1** Default page size is 10 cases per page
- **1.2** Page size is configurable with options: 10, 25, 50, 100
- **1.3** Page size preference is persisted in URL query parameter

### 2. API Changes
- **2.1** Create new `api_listCasesPaginated(limit: number, offset: number)` function
- **2.2** Return paginated results with metadata: `data`, `totalCount`, `currentPage`, `pageSize`, `totalPages`
- **2.2.1** `data`: Array of ValuationCase objects for the current page
- **2.2.2** `totalCount`: Total number of cases matching filters (if any)
- **2.2.3** `currentPage`: Current page number (1-indexed)
- **2.2.4** `pageSize`: Number of items per page
- **2.2.5** `totalPages`: Total number of pages available
- **2.3** API maintains current sorting behavior (descending by `updated_at`)
- **2.4** Support filtering parameters for server-side filtering integration
- **2.4.1** search (text search across caseNumber, requestNumber, customer, bank, branch, engineer)
- **2.4.2** stage, bankId, branchId, assignedEngineerId, assignedMakerId, assignedByCheckerId

### 3. Client-Side Filtering Integration
- **3.1** Client-side filtering still works (search, stage, bank, branch, engineer, maker, checker)
- **3.2** Filter changes reset to page 1
- **3.3** Filter state is preserved when navigating between pages
- **3.4** Pagination controls show filtered count, not total count
- **3.5** Filtering triggers re-fetch of paginated data

### 4. Pagination Controls UI
- **4.1** Pagination controls appear at bottom of cases list (below mobile cards and desktop table)
- **4.2** Controls include:
  - **4.2.1** Page number indicators (current page / total pages)
  - **4.2.2** Previous/Next buttons
  - **4.2.3** Page size selector (10, 25, 50, 100)
  - **4.2.4** Total count display
- **4.3** Previous/Next buttons are disabled when at first/last page
- **4.4** Clicking page number navigates to that page
- **4.5** Page size selector updates URL query parameter and triggers data refresh

### 5. Loading States
- **5.1** Loading state shows while fetching next page (skeleton loading or spinner)
- **5.2** Empty state handles zero results (filtered or empty database)
- **5.3** Error state displays if pagination API call fails with retry option

### 6. Mobile Responsiveness
- **6.1** Pagination controls work on mobile devices
- **6.2** Page size selector is optional or simplified for mobile
- **6.3** No layout breakage on small screens
- **6.4** Touch-friendly controls (minimum 44px hit area)

### 7. Backward Compatibility
- **7.1** Existing client-side filtering functionality is preserved
- **7.2** No breaking changes to existing API consumers
- **7.3** Existing URL navigation (case details) continues to work
- **7.4** Optional: Keep `api_listCases()` for non-paginated usage (e.g., dropdowns)

### 8. Edge Cases
- **8.1** Invalid page number (0 or negative) redirects to page 1
- **8.2** Page beyond total pages redirects to last valid page
- **8.3** Filter changes reset pagination to page 1
- **8.4** Very small result sets (< page size) display correctly
- **8.5** Search with no results shows empty state with helpful message
- **8.6** Rapid filter changes debounce API calls (if needed for performance)

## Glossary

| Term | Definition |
|------|------------|
| **Pagination** | Dividing content into discrete pages |
| **Offset** | Number of records to skip before returning results |
| **Limit** | Maximum number of records to return per page |
| **Total Count** | Total number of records matching filters |
| **Total Pages** | Total number of pages available (totalCount / pageSize) |

## Non-Requirements

- **NR1** Server-side filtering (client-side filtering remains)
- **NR2** Sorting controls (current sort by `updated_at` is fixed)
- **NR3** Infinite scroll (explicit pagination controls required)
- **NR4** URL state persistence (query parameters only for pagination)