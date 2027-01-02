/**
 * Central domain types for the valuation case-management app.
 * Aligned with docs/domain-foundation.md.
 */

export type Role = "SUPER_ADMIN" | "ADMIN" | "SITE_ENGINEER" | "MAKER" | "CHECKER" | "UPLOADER";

export type CaseStage =
  | "CREATED"
  | "ASSIGNED"
  | "FIELD_VISIT_PENDING"
  | "FIELD_VISIT_SUBMITTED"
  | "HOLD"
  // Set when a Checker assigns a Maker to a case whose field visit is submitted.
  | "MAKER_ASSIGNED"
  | "MAKER_PENDING"
  | "MAKER_COMPLETED"
  | "CHECKER_PENDING"
  | "CHECKER_COMPLETED"
  | "UPLOADER_PENDING"
  | "COMPLETED";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface Customer {
  id: string;
  name: string;
  contact: string;
  email?: string;
  address: string;
  alternativeContactPersonName?: string;
  alternativePhoneNumber?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Bank {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface Branch {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ValuationCase {
  id: string;
  /** Internally generated, e.g. VAL-2026-0001. */
  caseNumber: string;
  /** Manually entered by Admin: external bank/customer request reference. */
  requestNumber: string;
  customerId: string;
  bankId: string;
  branchId: string;
  assignedEngineerId: string;
  /** Neon Auth UUID of the Maker assigned by a Checker. Empty when unassigned. */
  assignedMakerId: string;
  /** Neon Auth UUID of the Checker who assigned the Maker. Empty when unassigned. */
  assignedByCheckerId: string;
  /** Neon Auth UUID of the Checker/admin who submitted the case to the Uploader. Empty until then. */
  checkedById: string;
  /** Neon Auth UUID of the Uploader/admin who marked the upload completed. Empty until then. */
  uploadedById: string;
  stage: CaseStage;
  /** Stage to restore when a held case is resumed. */
  heldFromStage?: CaseStage;
  /** Neon Auth UUID of the user who placed the case on hold. */
  heldById?: string;
  /** Timestamp when the case was placed on hold. */
  heldAt?: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  /** Date the site visit was conducted (YYYY-MM-DD). Present once the field visit is submitted. */
  visitDate?: string;
}

export type FieldVisitStatus = "DRAFT" | "SUBMITTED";

export interface FieldVisit {
  id: string;
  caseId: string;
  /** Neon Auth UUID of the site engineer who owns this visit. */
  engineerId: string;

  // Original first-version fields (retained for the existing working flow).
  floor: string;
  building: string;
  ageOfBuilding: string;
  sqFeet: string;

  // Expanded report fields.
  visitDate?: string;
  gpsLatitude?: string;
  gpsLongitude?: string;

  // STEP 1 — Visit details
  personMet?: string;
  personPhone?: string;
  relationship?: string;
  otherRelationship?: string;
  relationshipRemarks?: string;

  // STEP 2 — Property details
  fullAddress?: string;
  landmark?: string;
  propertyType?: string;
  propertyTypeRemarks?: string;
  localityType?: string;
  occupancyStatus?: string;
  occupancyStatusRemarks?: string;
  occupancyWithName?: string;
  yearOfLiving?: string;

  // STEP 3 — Building information
  structureType?: string;
  structureTypeRemarks?: string;
  occupancyLevel?: string;
  floorsInBuilding?: string;
  locatedOnFloor?: string;
  flatsOnFloor?: string;
  wingsInBuilding?: string;
  liftsStaircases?: string;

  // STEP 4 — Construction details
  yearOfConstruction?: string;
  constructionStage?: string;
  workDescription?: string;
  flatIdentification?: string;
  plotDemarcation?: string;
  noOfLabor?: string;
  materialAtSite?: string;

  // STEP 5 — Property boundaries
  boundaryEast?: string;
  boundaryWest?: string;
  boundaryNorth?: string;
  boundarySouth?: string;

  // STEP 6 — Assessment details
  approachRoadCondition?: string;
  widthOfApproachRoad?: string;
  remarksApproachRoad?: string;
  societyNameBoard?: string;
  areaSqFt?: string;
  areaBasis?: string;
  rateBasis?: string;
  ratePerSqFt?: string;
  rentPerMonth?: string;
  negativePoints?: string;
  agentOpinion?: string;

  // STEP 7 — Final remarks
  finalRemarks?: string;

  status: FieldVisitStatus;
  createdAt: string;
  updatedAt: string;
  /** Timestamp when the field visit was submitted. Immutable once set. */
  submittedAt?: string;
  /**
   * Neon Auth UUID of the Maker/admin who last edited this visit.
   * Independent of `engineerId` (original submitter) so edit attribution is preserved.
   */
  updatedById?: string;
  /**
   * Neon Auth UUID of the Checker who edited this visit during their review
   * (CHECKER_PENDING stage). Independent of `updatedById` (the Maker's edit)
   * so both attributions are preserved permanently.
   */
  checkerUpdatedById?: string;
}

export interface CaseHistoryEntry {
  id: string;
  caseId: string;
  action: string;
  fromStage?: CaseStage;
  toStage?: CaseStage;
  performedById: string;
  performedAt: string;
  note?: string;
}

export interface MakerValuation {
  id: string;
  caseId: string;
  // Basic Details
  dateOfValuation: string; // ISO date string
  dateOfInspection: string; // ISO date string
  refNo: string;
  branch: string;
  bankName: string;
  engineerName: string;
  processingOfficerName: string;
  // Additional Fields
  purchaserName?: string | undefined;
  typeOfProperty?: string | undefined;
  flatNo?: string | undefined;
  locatedOnFloor?: string | undefined;
  wing?: string | undefined;
  buildingName?: string | undefined;
  landmark?: string | undefined;
  roadNameArea?: string | undefined;
  location?: string | undefined;
  plotNo?: string | undefined;
  ctsNo?: string | undefined;
  sNo?: string | undefined;
  other?: string | undefined;
  village?: string | undefined;
  wardNo?: string | undefined;
  taluka?: string | undefined;
  blockNo?: string | undefined;
  district?: string | undefined;
  pinCode?: string | undefined;
  // Audit Fields
  /**
   * Neon Auth UUID of the Maker/admin who created this valuation.
   * Immutable original creation record.
   */
  createdById: string;
  /**
   * Timestamp when the valuation was originally created.
   * Immutable original creation record.
   */
  createdAt: string;
  /**
   * Neon Auth UUID of the Checker who edited this valuation during their review.
   * Absent when the valuation has only ever been submitted (never edited by Checker).
   */
  checkerUpdatedById?: string;
  /**
   * Timestamp when the Checker last edited this valuation.
   */
  checkerUpdatedAt?: string;
  // General Section Fields
  purposeOfValuation?: string | undefined;
  documentsName1?: string | undefined;
  documentsDetails1?: string | undefined;
  documentsName2?: string | undefined;
  documentsDetails2?: string | undefined;
  documentsName3?: string | undefined;
  documentsDetails3?: string | undefined;
  documentsName4?: string | undefined;
  documentsDetails4?: string | undefined;
  documentsName5?: string | undefined;
  documentsDetails5?: string | undefined;
  documentsName6?: string | undefined;
  documentsDetails6?: string | undefined;
  nameOfOwner?: string | undefined;
  address?: string | undefined;
  configurationInShort?: string | undefined;
  configurationFullDescription?: string | undefined;
  locality?: string | undefined;
  classOfLocality1?: string | undefined;
  classOfLocality2?: string | undefined;
  classOfLocality3?: string | undefined;
  municipalCorporation?: string | undefined;
  typeOfLand?: string | undefined;
  genuinenessOrAuthenticity?: string | undefined;
  anyOtherComments?: string | undefined;
  nosOfFloor?: string | undefined;
  nosOfStaircase?: string | undefined;
  nosOfLifts?: string | undefined;
  // Boundaries Section
  boundaryPropertyNorth?: string | undefined;
  boundaryPropertySouth?: string | undefined;
  boundaryPropertyEast?: string | undefined;
  boundaryPropertyWest?: string | undefined;
  boundaryPropertyMeasured?: string | undefined;
  boundarySiteNorth?: string | undefined;
  boundarySiteSouth?: string | undefined;
  boundarySiteEast?: string | undefined;
  boundarySiteWest?: string | undefined;
  boundarySiteMeasured?: string | undefined;
  boundaryApprovedNorth?: string | undefined;
  boundaryApprovedSouth?: string | undefined;
  boundaryApprovedEast?: string | undefined;
  boundaryApprovedWest?: string | undefined;
  latitude?: string | undefined;
  longitude?: string | undefined;
  occupancy?: string | undefined;
  occupancyRemarks?: string | undefined;
  // Apartment Section
  yearOfConstruction?: string | undefined;
  ageOfBuilding?: string | undefined;
  residualLife?: string | undefined;
  actualWorksCompleted?: string | undefined;
  depreciationPercentage?: string | undefined;
  typeOfStructure?: string | undefined;
  nosOfUnitPerFloor?: string | undefined;
  buildingType?: string | undefined;
  appearance?: string | undefined;
  qualityOfConstruction?: string | undefined;
  maintenance?: string | undefined;
  protectedWaterSupply?: string | undefined;
  undergroundSewerage?: string | undefined;
  nosOfParking?: string | undefined;
  compoundWall?: string | undefined;
  openCoveredParking?: string | undefined;
  pavementLaidAroundBuilding?: string | undefined;
  // Flat Section
  flooring?: string | undefined;
  doors?: string | undefined;
  windows?: string | undefined;
  fittings?: string | undefined;
  finishing?: string | undefined;
  assessmentNo?: string | undefined;
  taxAmount?: string | undefined;
  taxPaidInNameOf?: string | undefined;
  electricityServiceConnectionNo?: string | undefined;
  meterCardInNameOf?: string | undefined;
  meterCardDated?: string | undefined;
  undividedAreaOfLand?: string | undefined;
  // Marketability Section
  marketability?: string | undefined;
  positiveFactors?: string | undefined;
  negativeFactors?: string | undefined;
  // Area Calculation Section
  physicalMeasuredArea?: string | undefined;
  physicalMeasuredAreaBasis?: string | undefined;
  documentedArea?: string | undefined;
  documentedAreaBasis?: string | undefined;
  approvedPlanArea?: string | undefined;
  approvedPlanAreaBasis?: string | undefined;
  builtUpArea?: string | undefined;
  builtUpAreaBasis?: string | undefined;
  adoptedArea?: string | undefined;
  adoptedAreaBasis?: string | undefined;
  floorSpaceIndex?: string | undefined;
  // Rate Section
  rateRange?: string | undefined;
  adoptedRate?: string | undefined;
  buildingRate?: string | undefined;
  landRate?: string | undefined;
  insuranceValue?: string | undefined;
  // Details of Valuation Section
  marketValue?: string | undefined;
  carParkingValue?: string | undefined;
  otherAmount?: string | undefined; // Union Bank only — wardrobes, showcases, kitchen etc.
  residentialOrCommercialPurpose?: string | undefined; // Union Bank only — III UNIT point 13
  fairMarketValue?: string | undefined;
  realizableValuePercent?: string | undefined;
  realizableValue?: string | undefined;
  distressValuePercent?: string | undefined;
  distressValue?: string | undefined;
  govtReadyReckonerRatePerSqMtr?: string | undefined;
  govtReadyReckonerRatePerSqFt?: string | undefined;
  govtValue?: string | undefined;
  rentRangePerMonth?: string | undefined;
  // Remarks Section
  remarks?: string | undefined;
  pdfBytes: string; // Base64-encoded PDF
  // BOI DOCX caching (internal, not in API responses)
  boiDocxBytes?: string; // Base64-encoded DOCX, cached for BOI download
}

/**
 * Statistics derived from case data via SQL aggregates (COUNT, GROUP BY).
 * Used by the dashboard to avoid fetching full case records.
 */
export interface CaseStageStats {
  stage: CaseStage;
  count: number;
}

export interface DashboardStats {
  total: number;
  completed: number;
  pending: number;
  inProgress: number;
  byStage: Map<CaseStage, number>;
  recent: DashboardRecentCase[];
}

export interface DashboardRecentCase {
  id: string;
  caseNumber: string;
  stage: CaseStage;
  createdAt: string;
}