# Tasks: Server-Side Pagination for Cases List

## Prerequisites

- [x] Requirements.md created and validated
- [x] Design.md created and validated
- [ ] Database indexes created for filter fields

## Implementation Tasks

### Task 1: Create PaginationControls Component

**Priority:** High  
**Estimate:** 30 minutes  
**Dependencies:** None

Create a new reusable pagination controls component.

**Files to create:**
- `src/components/app/PaginationControls.tsx`

**Requirements:**
- Page number buttons with ellipsis for large page counts
- Previous/Next buttons with disabled states
- Page size selector (10, 25, 50, 100)
- Total count display
- Mobile-responsive layout

**Acceptance Criteria:**
- [ ] Component renders correctly with all props
- [ ] Previous/Next buttons disabled at boundaries
- [ ] Page size selector updates correctly
- [ ] Mobile layout works on small screens
- [ ] No TypeScript errors

### Task 2: Create Paginated API Function

**Priority:** High  
**Estimate:** 45 minutes  
**Dependencies:** None

Create a new API function for paginated case data.

**Files to modify:**
- `src/server/api.server.ts`

**Requirements:**
- New function `api_listCasesPaginated(limit, offset, filters?)`
- Return `PaginatedResult<ValuationCase>` with metadata
- Support filtering by: search, stage, bankId, branchId, assignedEngineerId, assignedMakerId, assignedByCheckerId
- Maintain existing sort order (descending by updated_at)
- Efficient total count query

**Acceptance Criteria:**
- [ ] Function returns correct paginated result structure
- [ ] Filtering works for all supported parameters
- [ ] Sort order matches existing implementation
- [ ] Total count query is efficient
- [ ] No TypeScript errors
- [ ] `tsc --noEmit` passes

### Task 3: Update cases.index.tsx - Pagination State

**Priority:** High  
**Estimate:** 45 minutes  
**Dependencies:** Task 1, Task 2

Add pagination state management to cases list page.

**Files to modify:**
- `src/routes/_app/cases.index.tsx`

**Requirements:**
- Add `currentPage` and `pageSize` state
- Parse pagination from URL query parameters
- Calculate offset for API calls
- Reset to page 1 when filters change
- Update URL when pagination changes

**Acceptance Criteria:**
- [ ] Pagination state parsed from URL on mount
- [ ] URL updates when page/pageSize changes
- [ ] Filter changes reset to page 1
- [ ] `offset` calculated correctly
- [ ] No TypeScript errors
- [ ] `tsc --noEmit` passes

### Task 4: Update cases.index.tsx - Fetch Paginated Data

**Priority:** High  
**Estimate:** 30 minutes  
**Dependencies:** Task 3

Replace existing API call with paginated version.

**Files to modify:**
- `src/routes/_app/cases.index.tsx`

**Requirements:**
- Replace `api_listCases()` with `api_listCasesPaginated(pageSize, offset, filters)`
- Keep React Query query key up to date with all filter state
- Update `isLoading`, `isError` handling
- Extract `data` array from paginated result

**Acceptance Criteria:**
- [ ] Paginated API called correctly
- [ ] React Query cache key includes all filter state
- [ ] Data displayed correctly from `paginatedData.data`
- [ ] Loading/error states work correctly
- [ ] No TypeScript errors
- [ ] `tsc --noEmit` passes

### Task 5: Update cases.index.tsx - Filtering Integration

**Priority:** High  
**Estimate:** 30 minutes  
**Dependencies:** Task 4

Integrate client-side filtering with paginated data.

**Files to modify:**
- `src/routes/_app/cases.index.tsx`

**Requirements:**
- Client-side filtering still operates on `paginatedData.data`
- Filter changes reset to page 1
- Filter state preserved across page navigation
- Display filtered count in filter bar

**Acceptance Criteria:**
- [ ] Client-side filters work on paginated data
- [ ] Filter changes reset to page 1
- [ ] Filter state persists across page navigation
- [ ] Display shows filtered count (not total)
- [ ] No TypeScript errors
- [ ] `tsc --noEmit` passes

### Task 6: Add Pagination Controls UI

**Priority:** High  
**Estimate:** 20 minutes  
**Dependencies:** Task 1

Add pagination controls to cases list page UI.

**Files to modify:**
- `src/routes/_app/cases.index.tsx`

**Requirements:**
- Render `PaginationControls` at bottom of card content
- Connect all handlers (previous, next, page change, page size change)
- Show below both mobile cards and desktop table
- Handle empty state appropriately

**Acceptance Criteria:**
- [ ] Pagination controls render at bottom
- [ ] All handlers connected correctly
- [ ] Controls work for both mobile and desktop
- [ ] Empty state shows without controls
- [ ] No TypeScript errors
- [ ] `tsc --noEmit` passes

### Task 7: Update Loading and Error States

**Priority:** Medium  
**Estimate:** 20 minutes  
**Dependencies:** Task 6

Improve loading and error states for pagination.

**Files to modify:**
- `src/routes/_app/cases.index.tsx`

**Requirements:**
- Loading skeleton for pagination
- Error state with retry option
- Handle very small result sets (< page size)

**Acceptance Criteria:**
- [ ] Loading skeleton shows during fetch
- [ ] Error state has retry button
- [ ] Small result sets display correctly
- [ ] No TypeScript errors
- [ ] `tsc --noEmit` passes

### Task 8: Database Indexes

**Priority:** High  
**Estimate:** 15 minutes  
**Dependencies:** None

Create indexes for filter fields to optimize query performance.

**Files to modify:**
- Database schema (run migrations)

**Requirements:**
- Index on `updated_at` (already exists, verify)
- Index on `stage`
- Index on `bank_id`
- Index on `branch_id`
- Index on `assigned_engineer_id`
- Index on `assigned_maker_id`
- Index on `assigned_by_checker_id`

**Acceptance Criteria:**
- [ ] All filter indexes created
- [ ] Migration generated with `drizzle-kit`
- [ ] Migration applied successfully
- [ ] Query planner uses indexes (verified with EXPLAIN)

### Task 9: Verify and Test

**Priority:** High  
**Estimate:** 60 minutes  
**Dependencies:** Tasks 1-8

Comprehensive testing of pagination implementation.

**Requirements:**
- [ ] Test with small dataset (< 10 cases)
- [ ] Test with medium dataset (10-100 cases)
- [ ] Test with large dataset (> 100 cases)
- [ ] Verify filter + pagination interaction
- [ ] Test mobile responsiveness
- [ ] Verify URL query parameters work
- [ ] Verify pagination resets on filter change
- [ ] Verify page size changes work
- [ ] Verify navigation from case cards works
- [ ] Run `tsc --noEmit` - no errors
- [ ] Run `npm run build` - no errors

## Verification

### Build Verification
```bash
cd e:\codefiles\va2
npx tsc --noEmit
npm run build
```

### Manual Testing Checklist

#### Pagination Controls
- [ ] Page 1 shows on initial load
- [ ] Next button disabled on page 1
- [ ] Previous button disabled on page 1
- [ ] Next button enables after navigating to page 2
- [ ] Clicking page number navigates correctly
- [ ] Page size selector changes count
- [ ] Count display updates correctly

#### Filtering Integration
- [ ] Search resets to page 1
- [ ] Stage filter resets to page 1
- [ ] Bank filter resets to page 1
- [ ] Branch filter resets to page 1
- [ ] Engineer filter resets to page 1
- [ ] Maker filter resets to page 1
- [ ] Checker filter resets to page 1
- [ ] Filter state preserved when navigating pages

#### Mobile
- [ ] Pagination controls visible on mobile
- [ ] Touch-friendly controls (44px+ hit area)
- [ ] No layout breakage
- [ ] Next/Previous buttons work

#### Edge Cases
- [ ] Page 0 redirects to page 1
- [ ] Page beyond total shows last page
- [ ] Very small result set displays correctly
- [ ] Zero results shows empty state
- [ ] Search with no results shows helpful message

## Rollback Plan

If issues are discovered:
1. Revert `src/routes/_app/cases.index.tsx`
2. Revert `src/components/app/PaginationControls.tsx` (delete file)
3. Run migration to remove indexes (if needed)
4. Test basic functionality restored