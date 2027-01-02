import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Form, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createMakerValuationSchema,
  typeOfPropertyOptions,
  localityOptions,
  classOfLocality1Options,
  classOfLocality2Options,
  classOfLocality3Options,
  typeOfLandOptions,
  genuinenessOptions,
  occupancyOptions,
  boundaryMeasuredOptions,
  occupancyStatusOptions,
  qualityOptions,
  yesNoOptions,
  typeOfStructureOptions,
  buildingTypeOptions,
  openCoveredParkingOptions,
  marketabilityOptions,
  areaBasisOptions,
  residentialOrCommercialPurposeOptions,
} from "@/schemas/makerValuation.schema";
import { api_createMakerValuation } from "@/data/makerValuation.functions";
import type { CreateMakerValuationInput } from "@/schemas/makerValuation.schema";
import type { FieldVisit, MakerValuation } from "@/types";

const makerValuationFields = [
  "dateOfValuation",
  "dateOfInspection",
  "refNo",
  "branch",
  "bankName",
  "engineerName",
  "processingOfficerName",
  "purchaserName",
  "typeOfProperty",
  "flatNo",
  "locatedOnFloor",
  "wing",
  "buildingName",
  "landmark",
  "roadNameArea",
  "location",
  "plotNo",
  "ctsNo",
  "sNo",
  "other",
  "village",
  "wardNo",
  "taluka",
  "blockNo",
  "district",
  "pinCode",
  "purposeOfValuation",
  "documentsName1",
  "documentsDetails1",
  "documentsName2",
  "documentsDetails2",
  "documentsName3",
  "documentsDetails3",
  "documentsName4",
  "documentsDetails4",
  "documentsName5",
  "documentsDetails5",
  "documentsName6",
  "documentsDetails6",
  "nameOfOwner",
  "address",
  "configurationInShort",
  "configurationFullDescription",
  "locality",
  "classOfLocality1",
  "classOfLocality2",
  "classOfLocality3",
  "municipalCorporation",
  "typeOfLand",
  "genuinenessOrAuthenticity",
  "anyOtherComments",
  "nosOfFloor",
  "nosOfStaircase",
  "nosOfLifts",
  "boundaryPropertyNorth",
  "boundaryPropertySouth",
  "boundaryPropertyEast",
  "boundaryPropertyWest",
  "boundarySiteNorth",
  "boundarySiteSouth",
  "boundarySiteEast",
  "boundarySiteWest",
  "boundaryPropertyMeasured",
  "boundarySiteMeasured",
  "boundaryApprovedNorth",
  "boundaryApprovedSouth",
  "boundaryApprovedEast",
  "boundaryApprovedWest",
  "latitude",
  "longitude",
  "occupancy",
  "occupancyRemarks",
  "yearOfConstruction",
  "ageOfBuilding",
  "residualLife",
  "actualWorksCompleted",
  "depreciationPercentage",
  "typeOfStructure",
  "nosOfUnitPerFloor",
  "buildingType",
  "appearance",
  "qualityOfConstruction",
  "maintenance",
  "protectedWaterSupply",
  "undergroundSewerage",
  "nosOfParking",
  "compoundWall",
  "openCoveredParking",
  "pavementLaidAroundBuilding",
  "flooring",
  "doors",
  "windows",
  "fittings",
  "finishing",
  "assessmentNo",
  "taxAmount",
  "taxPaidInNameOf",
  "electricityServiceConnectionNo",
  "meterCardInNameOf",
  "meterCardDated",
  "undividedAreaOfLand",
  "marketability",
  "positiveFactors",
  "negativeFactors",
  "physicalMeasuredArea",
  "physicalMeasuredAreaBasis",
  "documentedArea",
  "documentedAreaBasis",
  "approvedPlanArea",
  "approvedPlanAreaBasis",
  "builtUpArea",
  "builtUpAreaBasis",
  "adoptedArea",
  "adoptedAreaBasis",
  "floorSpaceIndex",
  "rateRange",
  "adoptedRate",
  "buildingRate",
  "landRate",
  "insuranceValue",
  "marketValue",
  "carParkingValue",
  "otherAmount",
  "residentialOrCommercialPurpose",
  "fairMarketValue",
  "realizableValuePercent",
  "realizableValue",
  "distressValuePercent",
  "distressValue",
  "govtReadyReckonerRatePerSqMtr",
  "govtReadyReckonerRatePerSqFt",
  "govtValue",
  "rentRangePerMonth",
  "remarks",
] as const satisfies readonly (keyof Omit<CreateMakerValuationInput, "caseId">)[];

// Frontend-only auto-growing textarea for the Page 2 document fields.
function AutoResizeTextarea(props: React.ComponentProps<typeof Textarea>) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [props.value]);

  return (
    <Textarea
      {...props}
      ref={textareaRef}
      rows={2}
      className={cn("resize-none overflow-hidden", props.className)}
    />
  );
}

function formString(value: unknown): string {
  return value == null ? "" : String(value);
}

function formDate(value: unknown): string {
  if (value instanceof Date) {
    const day = value.getDate().toString().padStart(2, "0");
    const month = (value.getMonth() + 1).toString().padStart(2, "0");
    const year = value.getFullYear();
    return `${day}-${month}-${year}`;
  }
  return formString(value).slice(0, 10);
}

function makerValuationToFormValues(
  caseId: string,
  valuation: MakerValuation,
): CreateMakerValuationInput {
  const values: Record<string, string> = { caseId };
  const source = valuation as unknown as Record<string, unknown>;
  for (const field of makerValuationFields) {
    const fieldValue = formString(source[field]);
    values[field] =
      field === "dateOfValuation" || field === "dateOfInspection"
        ? formDate(source[field])
        : field === "undividedAreaOfLand" && fieldValue.trim().toLowerCase() === "india"
          ? "NA"
          : fieldValue;
  }
  return values as CreateMakerValuationInput;
}

interface MakerValuationPrefill {
  dateOfValuation?: string;
  dateOfInspection?: string | undefined;
  refNo?: string;
  branch?: string;
  bankName?: string;
  engineerName?: string;
  processingOfficerName?: string;
}

interface MakerValuationFormProps {
  caseId: string;
  initialValues?: MakerValuation;
  fieldVisit?: Pick<FieldVisit, "gpsLatitude" | "gpsLongitude"> | null | undefined;
  prefill?: MakerValuationPrefill;
  /** Shows the Union Bank only fields (Other amount, Residential/Commercial purpose). */
  isUnionBank?: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function MakerValuationForm({
  caseId,
  initialValues,
  fieldVisit,
  prefill,
  isUnionBank = false,
  onSuccess,
  onCancel,
}: MakerValuationFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const formDefaultValues = useMemo(
    (): CreateMakerValuationInput =>
      initialValues
        ? {
          ...makerValuationToFormValues(caseId, initialValues),
          processingOfficerName: prefill?.processingOfficerName ?? initialValues.processingOfficerName,
        }
        : {
            caseId: caseId,
            dateOfValuation: prefill?.dateOfValuation ?? "",
            dateOfInspection: prefill?.dateOfInspection ?? "",
            refNo: prefill?.refNo ?? "",
            branch: prefill?.branch ?? "",
            bankName: prefill?.bankName ?? "",
            engineerName: prefill?.engineerName ?? "",
            processingOfficerName: prefill?.processingOfficerName ?? "",
            typeOfProperty: "",
            locatedOnFloor: "",
            landmark: "",
            occupancy: "",
            occupancyRemarks: "",
            yearOfConstruction: "",
            typeOfStructure: "" as CreateMakerValuationInput["typeOfStructure"],
            nosOfUnitPerFloor: "",
            purchaserName: "",
            flatNo: "",
            wing: "",
            buildingName: "",
            roadNameArea: "",
            location: "",
            plotNo: "",
            ctsNo: "",
            sNo: "",
            other: "",
            village: "",
            wardNo: "",
            taluka: "",
            blockNo: "",
            district: "",
            pinCode: "",
            purposeOfValuation: "",
            documentsName1: "",
            documentsDetails1: "",
            documentsName2: "",
            documentsDetails2: "",
            documentsName3: "",
            documentsDetails3: "",
            documentsName4: "",
            documentsDetails4: "",
            documentsName5: "",
            documentsDetails5: "",
            documentsName6: "",
            documentsDetails6: "",
            nameOfOwner: "",
            address: "",
            configurationInShort: "",
            configurationFullDescription: "",
            locality: "",
            classOfLocality1: "",
            classOfLocality2: "",
            classOfLocality3: "",
            municipalCorporation: "",
            typeOfLand: "",
            genuinenessOrAuthenticity: "",
            anyOtherComments: "",
            nosOfFloor: "",
            nosOfStaircase: "",
            nosOfLifts: "",
            boundaryPropertyNorth: "",
            boundaryPropertySouth: "",
            boundaryPropertyEast: "",
            boundaryPropertyWest: "",
            boundaryPropertyMeasured: "",
            boundarySiteNorth: "",
            boundarySiteSouth: "",
            boundarySiteEast: "",
            boundarySiteWest: "",
            boundarySiteMeasured: "",
            boundaryApprovedNorth: "",
            boundaryApprovedSouth: "",
            boundaryApprovedEast: "",
            boundaryApprovedWest: "",
            latitude: fieldVisit?.gpsLatitude ?? "",
            longitude: fieldVisit?.gpsLongitude ?? "",
            ageOfBuilding: "",
            residualLife: "",
            actualWorksCompleted: "",
            depreciationPercentage: "",
            buildingType: "",
            appearance: "",
            qualityOfConstruction: "",
            maintenance: "",
            protectedWaterSupply: "",
            undergroundSewerage: "",
            nosOfParking: "",
            compoundWall: "",
            openCoveredParking: "",
            pavementLaidAroundBuilding: "",
            flooring: "",
            doors: "",
            windows: "",
            fittings: "",
            finishing: "",
            assessmentNo: "",
            taxAmount: "",
            taxPaidInNameOf: "",
            electricityServiceConnectionNo: "",
            meterCardInNameOf: "",
            meterCardDated: "",
            undividedAreaOfLand: "NA",
            marketability: "",
            positiveFactors: "",
            negativeFactors: "",
            physicalMeasuredArea: "",
            physicalMeasuredAreaBasis: "",
            documentedArea: "",
            documentedAreaBasis: "",
            approvedPlanArea: "",
            approvedPlanAreaBasis: "",
            builtUpArea: "",
            builtUpAreaBasis: "",
            adoptedArea: "",
            adoptedAreaBasis: "",
            floorSpaceIndex: "",
            rateRange: "",
            adoptedRate: "",
            buildingRate: "",
            landRate: "",
            insuranceValue: "",
            marketValue: "",
            carParkingValue: "",
            otherAmount: "",
            residentialOrCommercialPurpose: "",
            fairMarketValue: "",
            realizableValuePercent: "95",
            realizableValue: "",
            distressValuePercent: "80",
            distressValue: "",
            govtReadyReckonerRatePerSqMtr: "",
            govtReadyReckonerRatePerSqFt: "",
            govtValue: "",
            rentRangePerMonth: "",
            remarks: "",
          },
    [caseId, initialValues, fieldVisit, prefill],
  );

  const form = useForm<CreateMakerValuationInput>({
    resolver: zodResolver(createMakerValuationSchema),
    defaultValues: formDefaultValues,
  });

  // Checker identity may resolve after the valuation form first mounts.
  // Keep the Processing Officer field in sync without overwriting a manual edit
  // on unrelated rerenders.
  useEffect(() => {
    if (prefill?.processingOfficerName) {
      form.setValue("processingOfficerName", prefill.processingOfficerName, { shouldDirty: false });
    }
  }, [form, prefill?.processingOfficerName]);

  const occupancy = form.watch("occupancy");
  useEffect(() => {
    if (occupancy !== "Other") {
      form.setValue("occupancyRemarks", "", { shouldDirty: true, shouldValidate: true });
    }
  }, [form, occupancy]);
  const govtReadyReckonerRatePerSqMtr = form.watch("govtReadyReckonerRatePerSqMtr");
  useEffect(() => {
    const ratePerSqMtr = Number(govtReadyReckonerRatePerSqMtr);
    form.setValue(
      "govtReadyReckonerRatePerSqFt",
      Number.isFinite(ratePerSqMtr) && ratePerSqMtr > 0 ? (ratePerSqMtr / 10.7641).toFixed(2) : "",
      { shouldValidate: true },
    );
  }, [form, govtReadyReckonerRatePerSqMtr]);

  const adoptedRate = form.watch("adoptedRate");
  const buildingRate = form.watch("buildingRate");
  useEffect(() => {
    const adopted = Number(adoptedRate);
    const building = Number(buildingRate);
    if (Number.isFinite(adopted) && Number.isFinite(building) && adopted > 0 && building > 0) {
      const land = adopted - building;
      form.setValue("landRate", land.toFixed(2), { shouldValidate: true, shouldDirty: true });
    } else if (adopted === 0 && building === 0) {
      form.setValue("landRate", "", { shouldValidate: true });
    }
  }, [form, adoptedRate, buildingRate]);

  // Live Fair Market Value = Market Value + Other Amount (Union only) + Car Parking.
  // Null until adopted area and rate are entered (matches previous behaviour).
  const watchedAdoptedArea = form.watch("adoptedArea");
  const watchedCarParking = form.watch("carParkingValue");
  const watchedOtherAmount = form.watch("otherAmount");
  const liveFairMarketValue =
    watchedAdoptedArea && adoptedRate
      ? Number(watchedAdoptedArea) * Number(adoptedRate) +
        (isUnionBank && watchedOtherAmount ? Number(watchedOtherAmount) : 0) +
        (watchedCarParking ? Number(watchedCarParking) : 0)
      : null;

  // Recalculate landRate after form reset (for editing existing records)
  useEffect(() => {
    const adopted = Number(adoptedRate);
    const building = Number(buildingRate);
    if (Number.isFinite(adopted) && Number.isFinite(building) && adopted > 0 && building > 0) {
      const land = adopted - building;
      form.setValue("landRate", land.toFixed(2), { shouldValidate: true, shouldDirty: false });
    }
  }, [caseId, initialValues]);
  const handleAutoFill = () => {
    const today = new Date().toISOString().split("T")[0];
    form.reset({
      caseId: caseId,
      dateOfValuation: today,
      dateOfInspection: today,
      refNo: "REF-DEV-001",
      branch: "Dev Branch",
      bankName: "Dev Bank",
      engineerName: "Dev Engineer",
      processingOfficerName: "Dev Processing Officer",
      purchaserName: "John Developer",
      typeOfProperty: "Residential Flat",
      flatNo: "101",
      locatedOnFloor: "1st Floor",
      wing: "A",
      buildingName: "Dev Towers",
      landmark: "Near Dev Park",
      roadNameArea: "Developer Street",
      location: "Dev City",
      plotNo: "123",
      ctsNo: "456",
      sNo: "789",
      other: "Dev Area",
      village: "Dev Village",
      wardNo: "W1",
      taluka: "Dev Taluka",
      blockNo: "B1",
      district: "Dev District",
      pinCode: "123456",
      purposeOfValuation: "Bank Loan",
      documentsName1: "Title Deed",
      documentsDetails1: "Document 1 details",
      documentsName2: "Agreement",
      documentsDetails2: "Document 2 details",
      documentsName3: "Plan",
      documentsDetails3: "Document 3 details",
      documentsName4: "",
      documentsDetails4: "",
      documentsName5: "",
      documentsDetails5: "",
      documentsName6: "",
      documentsDetails6: "",
      nameOfOwner: "Dev Owner",
      address: "123 Dev Street, Dev City",
      configurationInShort: "3BHK",
      configurationFullDescription: "3 Bedroom, Hall, Kitchen with modern amenities",
      locality: "Residential",
      classOfLocality1: "High",
      classOfLocality2: "Urban",
      classOfLocality3: "Posh class",
      municipalCorporation: "Dev Municipal Corp",
      typeOfLand: "Freehold",
      genuinenessOrAuthenticity: "Yes",
      anyOtherComments: "Dev property for testing",
      nosOfFloor: "15",
      nosOfStaircase: "2",
      nosOfLifts: "2",
      boundaryPropertyNorth: "Street",
      boundaryPropertySouth: "Garden",
      boundaryPropertyEast: "Park",
      boundaryPropertyWest: "Building",
      boundaryPropertyMeasured: "As per actuals",
      boundarySiteNorth: "100m",
      boundarySiteSouth: "100m",
      boundarySiteEast: "100m",
      boundarySiteWest: "100m",
      boundarySiteMeasured: "As per actuals",
      boundaryApprovedNorth: "Lobby / Lifts / Staircase",
      boundaryApprovedSouth: "Marginal Space",
      boundaryApprovedEast: "Marginal Space",
      boundaryApprovedWest: "Marginal Space",
      latitude: "19.0760",
      longitude: "72.8777",
      occupancy: "Self-occupied",
      yearOfConstruction: "2020",
      ageOfBuilding: "4",
      residualLife: "50",
      actualWorksCompleted: "100",
      depreciationPercentage: "16",
      typeOfStructure: "RCC",
      nosOfUnitPerFloor: "4",
      buildingType: "Residential",
      appearance: "Good",
      qualityOfConstruction: "Good",
      maintenance: "Good",
      protectedWaterSupply: "Yes",
      undergroundSewerage: "Yes",
      nosOfParking: "2",
      compoundWall: "Yes",
      openCoveredParking: "Covered",
      pavementLaidAroundBuilding: "Yes",
      flooring: "Marble",
      doors: "Wooden",
      windows: "Aluminum",
      fittings: "Brass",
      finishing: "Premium",
      assessmentNo: "ASS-001",
      taxAmount: "5000",
      taxPaidInNameOf: "Owner Name",
      electricityServiceConnectionNo: "ELEC-001",
      meterCardInNameOf: "Owner Name",
      meterCardDated: today,
      undividedAreaOfLand: "250",
      marketability: "Good",
      positiveFactors: "Prime location, near metro",
      negativeFactors: "Old building",
      // Area Calculation
      physicalMeasuredArea: "1000",
      physicalMeasuredAreaBasis: "CA",
      documentedArea: "1000",
      documentedAreaBasis: "RERA CA",
      approvedPlanArea: "1000",
      approvedPlanAreaBasis: "BUA",
      builtUpArea: "800",
      builtUpAreaBasis: "BUA",
      adoptedArea: "1000",
      adoptedAreaBasis: "CA",
      floorSpaceIndex: "2.5",
      // Rate Section
      rateRange: "5000",
      adoptedRate: "5000",
      buildingRate: "3000",
      landRate: "2000",
      insuranceValue: "2400000.00",
      marketValue: "5000000.00",
      carParkingValue: "100000",
      otherAmount: isUnionBank ? "200000" : "",
      residentialOrCommercialPurpose: isUnionBank ? "Residential" : "",
      fairMarketValue: isUnionBank ? "5300000.00" : "5100000.00",
      realizableValuePercent: "95",
      realizableValue: "4845000.00",
      distressValuePercent: "80",
      distressValue: "4080000.00",
      govtReadyReckonerRatePerSqMtr: "4000",
      govtReadyReckonerRatePerSqFt: "370",
      govtValue: "4000000.00",
      rentRangePerMonth: "₹25,000–₹30,000",
      remarks: "Dev test property - all formulas will auto-calculate",
    } as CreateMakerValuationInput);
  };

  const handleSubmit = async (values: CreateMakerValuationInput) => {
    setIsSubmitting(true);
    try {
      // Calculate formula-based values
      const adoptedArea = values.adoptedArea ? Number(values.adoptedArea) : 0;
      const adoptedRate = values.adoptedRate ? Number(values.adoptedRate) : 0;
      const builtUpArea = values.builtUpArea ? Number(values.builtUpArea) : 0;
      const buildingRate = values.buildingRate ? Number(values.buildingRate) : 0;
      const carParkingValue = values.carParkingValue ? Number(values.carParkingValue) : 0;
      // Union Bank only: wardrobes, showcases, kitchen etc. Always 0 for other banks.
      const otherAmount = isUnionBank && values.otherAmount ? Number(values.otherAmount) : 0;
      const govtReadyReckonerRatePerSqMtr = values.govtReadyReckonerRatePerSqMtr
        ? Number(values.govtReadyReckonerRatePerSqMtr)
        : 0;

      const insuranceValue = builtUpArea * buildingRate;
      const marketValue = adoptedArea * adoptedRate;
      const fairMarketValue = marketValue + otherAmount + carParkingValue;
      const realizableValuePercent = Number(values.realizableValuePercent);
      const distressValuePercent = Number(values.distressValuePercent);
      const realizableValue = fairMarketValue * (realizableValuePercent / 100);
      const distressValue = fairMarketValue * (distressValuePercent / 100);
      const govtReadyReckonerRatePerSqFt = govtReadyReckonerRatePerSqMtr / 10.7641;

      // Update values with calculated amounts
      const submissionData: CreateMakerValuationInput = {
        ...values,
        insuranceValue:
          insuranceValue > 0 ? insuranceValue.toString() : values.insuranceValue || "",
        marketValue: marketValue > 0 ? marketValue.toString() : values.marketValue || "",
        fairMarketValue:
          fairMarketValue > 0 ? fairMarketValue.toString() : values.fairMarketValue || "",
        realizableValue:
          realizableValue > 0 ? realizableValue.toString() : values.realizableValue || "",
        distressValue: distressValue > 0 ? distressValue.toString() : values.distressValue || "",
        govtReadyReckonerRatePerSqFt:
          govtReadyReckonerRatePerSqMtr > 0
            ? govtReadyReckonerRatePerSqFt.toFixed(2)
            : values.govtReadyReckonerRatePerSqFt || "",
        govtValue: values.govtValue || "",
      };

      // These fields are auto-calculated or genuinely optional — exclude from
      // the required-field gate so they never block submission.
      const optionalOrCalculatedFields = new Set([
        "insuranceValue",
        "marketValue",
        "fairMarketValue",
        "realizableValue",
        "distressValue",
        "govtReadyReckonerRatePerSqFt",
        "govtValue",
        // Boundary fields optional in schema
        "boundaryPropertyMeasured",
        "boundarySiteMeasured",
        "boundaryApprovedNorth",
        "boundaryApprovedSouth",
        "boundaryApprovedEast",
        "boundaryApprovedWest",
        // Union Bank only — optional
        "otherAmount",
        "residentialOrCommercialPurpose",
        // Additional Details — optional
        "flatNo",
        "locatedOnFloor",
        "wing",
        "buildingName",
        "landmark",
        "roadNameArea",
        "location",
        "plotNo",
        "ctsNo",
        "sNo",
        "other",
        "village",
        "wardNo",
        "taluka",
        "blockNo",
        "district",
        "pinCode",
        "address",
      ]);

      const missingFields = makerValuationFields.filter(
        (field) => !optionalOrCalculatedFields.has(field) && !submissionData[field]?.trim(),
      );
      if (missingFields.length > 0) {
        const fieldLabels: Record<string, string> = {
          dateOfValuation: "Date of Valuation",
          dateOfInspection: "Date of Inspection",
          refNo: "Ref. No.",
          branch: "Branch",
          bankName: "Bank Name",
          engineerName: "Engineer Name",
          processingOfficerName: "Processing Officer Name",
          purchaserName: "Purchaser Name",
          typeOfProperty: "Type of Property",
          flatNo: "Flat No.",
          locatedOnFloor: "Located on Floor",
          wing: "Wing",
          buildingName: "Building Name",
          landmark: "Landmark",
          roadNameArea: "Road Name & Area",
          location: "Location",
          plotNo: "Plot No.",
          ctsNo: "C.T.S No.",
          sNo: "S. No.",
          other: "Other",
          village: "Village",
          wardNo: "Ward No.",
          taluka: "Taluka",
          blockNo: "Block No.",
          district: "District",
          pinCode: "Pin Code",
          purposeOfValuation: "Purpose of Valuation",
          documentsName1: "Documents Name (1)",
          documentsDetails1: "Details of Documents Name (1)",
          documentsName2: "Approved plan / Occupancy certificate",
          documentsDetails2: "Details of Approved plan / Occupancy certificate",
          documentsName3: "Documents Name (3)",
          documentsDetails3: "Details of Documents Name (3)",
          documentsName4: "Documents Name (4)",
          documentsDetails4: "Details of Documents Name (4)",
          documentsName5: "Documents Name (5)",
          documentsDetails5: "Details of Documents Name (5)",
          documentsName6: "Documents Name (6)",
          documentsDetails6: "Details of Documents Name (6)",
          nameOfOwner: "Name of Owner",
          address: "Address",
          configurationInShort: "Configuration (In Short)",
          configurationFullDescription: "Configuration (full description)",
          locality: "Locality",
          classOfLocality1: "Class of locality (1)",
          classOfLocality2: "Class of locality (2)",
          classOfLocality3: "Class of locality (3)",
          municipalCorporation: "Municipal Corporation",
          typeOfLand: "Type of Land",
          genuinenessOrAuthenticity: "Genuineness or Authenticity",
          anyOtherComments: "Any other comments",
          nosOfFloor: "Nos. of Floor",
          nosOfStaircase: "Nos. of Staircase",
          nosOfLifts: "Nos. of Lifts",
          boundaryPropertyNorth: "Boundary Property North",
          boundaryPropertySouth: "Boundary Property South",
          boundaryPropertyEast: "Boundary Property East",
          boundaryPropertyWest: "Boundary Property West",
          boundarySiteNorth: "Boundary Site North",
          boundarySiteSouth: "Boundary Site South",
          boundarySiteEast: "Boundary Site East",
          boundarySiteWest: "Boundary Site West",
          boundaryApprovedNorth: "Boundary Approved Plan North",
          boundaryApprovedSouth: "Boundary Approved Plan South",
          boundaryApprovedEast: "Boundary Approved Plan East",
          boundaryApprovedWest: "Boundary Approved Plan West",
          latitude: "Latitude",
          longitude: "Longitude",
          occupancy: "Occupancy",
          yearOfConstruction: "Year of Construction",
          ageOfBuilding: "Age of Building",
          residualLife: "Residual Life",
          actualWorksCompleted: "Actual Works Completed (%)",
          depreciationPercentage: "Depreciation Percentage (%)",
          typeOfStructure: "Type of Structure",
          nosOfUnitPerFloor: "Nos. of unit per floor",
          buildingType: "Building",
          appearance: "Appearance",
          qualityOfConstruction: "Quality of Construction",
          maintenance: "Maintenance",
          protectedWaterSupply: "Protected Water Supply",
          undergroundSewerage: "Underground Sewerage",
          nosOfParking: "Nos. of Parking",
          compoundWall: "Compound Wall",
          openCoveredParking: "Open / Covered parking",
          pavementLaidAroundBuilding: "Pavement laid around the Building",
          flooring: "Flooring",
          doors: "Doors",
          windows: "Windows",
          fittings: "Fittings",
          finishing: "Finishing",
          assessmentNo: "Assessment No",
          taxAmount: "Tax Amount",
          taxPaidInNameOf: "Tax Paid in the name of",
          electricityServiceConnectionNo: "Electricity Service Connection No",
          meterCardInNameOf: "Meter Card is in the name of",
          meterCardDated: "Meter Card Dated",
          undividedAreaOfLand: "Undivided area of land",
          marketability: "Marketability",
          positiveFactors: "Positive Factors",
          negativeFactors: "Negative Factors",
          physicalMeasuredArea: "Physical Measured Area",
          physicalMeasuredAreaBasis: "Physical Measured Area Basis",
          documentedArea: "Documented Area",
          documentedAreaBasis: "Documented Area Basis",
          approvedPlanArea: "Approved Plan Area",
          approvedPlanAreaBasis: "Approved Plan Area Basis",
          builtUpArea: "Built Up Area",
          builtUpAreaBasis: "Built Up Area Basis",
          adoptedArea: "Adopted Area",
          adoptedAreaBasis: "Adopted Area Basis",
          floorSpaceIndex: "Floor Space Index",
          rateRange: "Rate Range",
          adoptedRate: "Adopted Rate",
          buildingRate: "Building Rate",
          landRate: "Land Rate",
          insuranceValue: "Insurance Value",
          carParkingValue: "Car Parking Value",
          otherAmount: "Other Amount",
          residentialOrCommercialPurpose: "Residential / Commercial Purpose",
          fairMarketValue: "Fair Market Value",
          realizableValuePercent: "Realizable Value %",
          realizableValue: "Realizable Value",
          distressValuePercent: "Distress Value %",
          distressValue: "Distress Value",
          govtReadyReckonerRatePerSqMtr: "Govt Ready Reckoner Rate Per Sq Mtr",
          govtReadyReckonerRatePerSqFt: "Govt Ready Reckoner Rate Per Sq Ft",
          govtValue: "Govt. Value",
          rentRangePerMonth: "Rent Range Per Month",
          remarks: "Remarks",
        };

        missingFields.forEach((field) => {
          const label = fieldLabels[field] || field;
          form.setError(field, { type: "required", message: `${label} is required` });
        });

        const fieldNames = missingFields.map((f) => (fieldLabels[f] || f)).join(", ");
        toast.error(`${missingFields.length} field${missingFields.length === 1 ? "" : "s"} required: ${fieldNames}`);

        return;
      }

      await api_createMakerValuation(submissionData);
      toast.success(
        initialValues ? "Valuation updated successfully" : "Valuation created successfully",
      );
      form.reset();
      onSuccess?.();
    } catch (error) {
      console.error("Failed to save valuation:", error);
      const errorMsg = error instanceof Error ? error.message : "Failed to save valuation";
      toast.error(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Create Valuation</CardTitle>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleAutoFill}
            className="feature-hidden-dev-autofill text-xs text-blue-600"
          >
            📝 Dev Auto-Fill
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit, (errors) => {
              const fields = Object.keys(errors).join(", ");
              console.error("Zod validation errors:", errors);
              toast.error(`Validation failed on: ${fields}`);
            })} className="space-y-8">
            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Basic Details</h3>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                <FormField
                  control={form.control}
                  name="dateOfValuation"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Date of Valuation *</FormLabel>
                      <Input type="date" {...field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="dateOfInspection"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Date of Inspection *</FormLabel>
                      <Input type="date" {...field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="refNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Ref. No. *</FormLabel>
                      <Input placeholder="Enter reference number" {...field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="branch"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Branch *</FormLabel>
                      <Input placeholder="Enter branch" {...field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="bankName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bank Name *</FormLabel>
                      <Input placeholder="Enter bank name" {...field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="engineerName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Engineer Name *</FormLabel>
                      <Input placeholder="Enter engineer name" {...field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="processingOfficerName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Processing Officer Name *</FormLabel>
                      <Input placeholder="Enter processing officer name" {...field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Additional Details</h3>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                <FormField
                  control={form.control}
                  name="purchaserName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Purchaser Name</FormLabel>
                      <Input placeholder="Enter purchaser name" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="typeOfProperty"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Type of Property</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          {typeOfPropertyOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="flatNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Flat No.</FormLabel>
                      <Input placeholder="Enter flat no." {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="locatedOnFloor"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Located on Floor</FormLabel>
                      <Input placeholder="Enter floor" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="wing"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Wing</FormLabel>
                      <Input placeholder="Enter wing" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="buildingName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Building Name</FormLabel>
                      <Input placeholder="Enter building name" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="landmark"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Landmark</FormLabel>
                      <Input placeholder="Enter landmark" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="roadNameArea"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Road Name & Area</FormLabel>
                      <Input placeholder="Enter road name & area" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Location</FormLabel>
                      <Input placeholder="Enter location" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="plotNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Plot No.</FormLabel>
                      <Input placeholder="Enter plot no." {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="ctsNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>C.T.S No.</FormLabel>
                      <Input placeholder="Enter CTS no." {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="sNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>S. No.</FormLabel>
                      <Input placeholder="Enter S. no." {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="other"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Other</FormLabel>
                      <Input placeholder="Enter other details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="village"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Village</FormLabel>
                      <Input placeholder="Enter village" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="wardNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Ward No.</FormLabel>
                      <Input placeholder="Enter ward no." {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="taluka"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Taluka</FormLabel>
                      <Input placeholder="Enter taluka" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="blockNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Block No.</FormLabel>
                      <Input placeholder="Enter block no." {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="district"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>District</FormLabel>
                      <Input placeholder="Enter district" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="pinCode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Pin Code</FormLabel>
                      <Input placeholder="Enter pin code" {...field} />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">General</h3>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                <FormField
                  control={form.control}
                  name="purposeOfValuation"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Purpose of Valuation</FormLabel>
                      <Input placeholder="Enter purpose" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsName1"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Documents Name (1)</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document name" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsDetails1"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Details of Documents Name (1)</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsName2"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Approved plan / Occupancy certificate</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document name" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsDetails2"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Details of Approved plan / Occupancy certificate</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsName3"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Documents Name (3)</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document name" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsDetails3"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Details of Documents Name (3)</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsName4"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Documents Name (4)</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document name" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsDetails4"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Details of Documents Name (4)</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsName5"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Documents Name (5)</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document name" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsDetails5"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Details of Documents Name (5)</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsName6"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Documents Name (6)</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document name" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentsDetails6"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Details of Documents Name (6)</FormLabel>
                      <AutoResizeTextarea placeholder="Enter document details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="nameOfOwner"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name of Owner</FormLabel>
                      <Input placeholder="Enter owner name" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="address"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Address</FormLabel>
                      <Input placeholder="Enter address" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="configurationInShort"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Configuration (In Short)</FormLabel>
                      <Input placeholder="e.g. 1BHK, 2BHK" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="configurationFullDescription"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Configuration (full description)</FormLabel>
                      <Input placeholder="e.g. 1 living, 1 Kitchen, 1 Bedroom" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="locality"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Locality</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select locality" />
                        </SelectTrigger>
                        <SelectContent>
                          {localityOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="classOfLocality1"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Class of locality (1)</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select class" />
                        </SelectTrigger>
                        <SelectContent>
                          {classOfLocality1Options.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="classOfLocality2"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Class of locality (2)</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select class" />
                        </SelectTrigger>
                        <SelectContent>
                          {classOfLocality2Options.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="classOfLocality3"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Class of locality (3)</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select class" />
                        </SelectTrigger>
                        <SelectContent>
                          {classOfLocality3Options.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="municipalCorporation"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Municipal Corporation</FormLabel>
                      <Input placeholder="Enter municipal corporation" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="typeOfLand"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Type of Land</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          {typeOfLandOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="genuinenessOrAuthenticity"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Genuineness or Authenticity</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select option" />
                        </SelectTrigger>
                        <SelectContent>
                          {genuinenessOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="anyOtherComments"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Any other comments</FormLabel>
                      <Input placeholder="Enter additional comments" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="nosOfFloor"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nos. of Floor</FormLabel>
                      <Input placeholder="Enter number of floors" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="nosOfStaircase"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nos. of Staircase</FormLabel>
                      <Input placeholder="Enter number of staircases" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="nosOfLifts"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nos. of Lifts</FormLabel>
                      <Input placeholder="Enter number of lifts" {...field} />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Boundaries</h3>
              <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
                {/* As per the Actuals - Left Side */}
                <div>
                  <h4 className="font-medium text-sm mb-3 pb-2 border-b">As per the Actuals</h4>
                  <div className="space-y-4">
                    <FormField
                      control={form.control}
                      name="boundaryPropertyNorth"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>North</FormLabel>
                          <Input placeholder="Enter north boundary" {...field} />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="boundaryPropertySouth"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>South</FormLabel>
                          <Input placeholder="Enter south boundary" {...field} />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="boundaryPropertyEast"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>East</FormLabel>
                          <Input placeholder="Enter east boundary" {...field} />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="boundaryPropertyWest"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>West</FormLabel>
                          <Input placeholder="Enter west boundary" {...field} />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>

                {/* As per the Deed - Right Side */}
                <div>
                  <h4 className="font-medium text-sm mb-3 pb-2 border-b">As per the Deed</h4>
                  <div className="space-y-4">
                    <FormField
                      control={form.control}
                      name="boundarySiteNorth"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>North</FormLabel>
                          <Input placeholder="Enter north boundary" {...field} />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="boundarySiteSouth"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>South</FormLabel>
                          <Input placeholder="Enter south boundary" {...field} />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="boundarySiteEast"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>East</FormLabel>
                          <Input placeholder="Enter east boundary" {...field} />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="boundarySiteWest"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>West</FormLabel>
                          <Input placeholder="Enter west boundary" {...field} />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              </div>
              {/* Boundary of property as per approved plan - Full Width */}
              <div className="mt-6">
                <h4 className="font-medium text-sm mb-3 pb-2 border-b">Boundary of property as per approved plan</h4>
                <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="boundaryApprovedNorth"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>North</FormLabel>
                        <Input placeholder="Enter north boundary" {...field} />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="boundaryApprovedSouth"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>South</FormLabel>
                        <Input placeholder="Enter south boundary" {...field} />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="boundaryApprovedEast"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>East</FormLabel>
                        <Input placeholder="Enter east boundary" {...field} />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="boundaryApprovedWest"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>West</FormLabel>
                        <Input placeholder="Enter west boundary" {...field} />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            </div>

            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Location</h3>
              <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
                <FormField
                  control={form.control}
                  name="latitude"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Latitude</FormLabel>
                      <Input className={fieldVisit?.gpsLatitude ? "border-emerald-300 bg-emerald-50/30" : ""} placeholder="Enter latitude" {...field} />
                      {fieldVisit?.gpsLatitude && (
                        <p className="text-xs text-muted-foreground">Fetched from Field Visit report</p>
                      )}
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="longitude"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Longitude</FormLabel>
                      <Input className={fieldVisit?.gpsLongitude ? "border-emerald-300 bg-emerald-50/30" : ""} placeholder="Enter longitude" {...field} />
                      {fieldVisit?.gpsLongitude && (
                        <p className="text-xs text-muted-foreground">Fetched from Field Visit report</p>
                      )}
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Occupancy Status</h3>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                <FormField
                  control={form.control}
                  name="occupancy"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Occupancy *</FormLabel>
                      <Select value={field.value ?? undefined} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select occupancy status" />
                        </SelectTrigger>
                        <SelectContent>
                          {occupancyStatusOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {occupancy === "Other" && (
                  <FormField
                    control={form.control}
                    name="occupancyRemarks"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2 lg:col-span-3">
                        <FormLabel>Additional Occupancy Remarks *</FormLabel>
                        <Textarea
                          placeholder="Please specify the occupancy details"
                          rows={3}
                          {...field}
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>
            </div>

            {/* Apartment Section */}
            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Apartment</h3>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                <FormField
                  control={form.control}
                  name="yearOfConstruction"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Year of Construction</FormLabel>
                      <Input placeholder="Enter year" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="ageOfBuilding"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Age of Building</FormLabel>
                      <Input placeholder="Enter age" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="residualLife"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Residual Life</FormLabel>
                      <Input placeholder="Enter residual life" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="actualWorksCompleted"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Actual Works Completed (%)</FormLabel>
                      <Input type="number" min="0" max="100" step="0.01" placeholder="Enter percentage" {...field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="depreciationPercentage"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Depreciation Percentage (%)</FormLabel>
                      <Input type="number" min="0" max="100" step="0.01" placeholder="Enter percentage" {...field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="typeOfStructure"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Type of Structure</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select type of structure" />
                        </SelectTrigger>
                        <SelectContent>
                          {typeOfStructureOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="nosOfUnitPerFloor"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nos. of unit per floor</FormLabel>
                      <Input placeholder="Enter number" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="buildingType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Building</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select building type" />
                        </SelectTrigger>
                        <SelectContent>
                          {buildingTypeOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="appearance"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Appearance</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select appearance" />
                        </SelectTrigger>
                        <SelectContent>
                          {qualityOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="qualityOfConstruction"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Quality of Construction</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select quality" />
                        </SelectTrigger>
                        <SelectContent>
                          {qualityOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="maintenance"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Maintenance</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select maintenance" />
                        </SelectTrigger>
                        <SelectContent>
                          {qualityOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="protectedWaterSupply"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Protected Water Supply</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select option" />
                        </SelectTrigger>
                        <SelectContent>
                          {yesNoOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="undergroundSewerage"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Underground Sewerage</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select option" />
                        </SelectTrigger>
                        <SelectContent>
                          {yesNoOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="nosOfParking"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nos. of Parking</FormLabel>
                      <Input placeholder="Enter number" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="compoundWall"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Compound Wall</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select option" />
                        </SelectTrigger>
                        <SelectContent>
                          {yesNoOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="openCoveredParking"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Open / Covered parking</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          {openCoveredParkingOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="pavementLaidAroundBuilding"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Pavement laid around the Building</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select option" />
                        </SelectTrigger>
                        <SelectContent>
                          {yesNoOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Flat Section */}
            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Flat</h3>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                <FormField
                  control={form.control}
                  name="flooring"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Flooring</FormLabel>
                      <Input placeholder="Enter flooring details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="doors"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Doors</FormLabel>
                      <Input placeholder="Enter doors details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="windows"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Windows</FormLabel>
                      <Input placeholder="Enter windows details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="fittings"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Fittings</FormLabel>
                      <Input placeholder="Enter fittings details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="finishing"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Finishing</FormLabel>
                      <Input placeholder="Enter finishing details" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="assessmentNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Assessment No</FormLabel>
                      <Input placeholder="Enter assessment number" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="taxAmount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tax Amount</FormLabel>
                      <Input placeholder="Enter tax amount" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="taxPaidInNameOf"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tax Paid in the name of</FormLabel>
                      <Input placeholder="Enter name" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="electricityServiceConnectionNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Electricity Service Connection No</FormLabel>
                      <Input placeholder="Enter connection number" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="meterCardInNameOf"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Meter Card is in the name of</FormLabel>
                      <Input placeholder="Enter name" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="meterCardDated"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Meter Card Dated</FormLabel>
                      <Input placeholder="Enter date" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="undividedAreaOfLand"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Undivided area of land</FormLabel>
                      <Input placeholder="Enter area" {...field} />
                    </FormItem>
                  )}
                />
                {isUnionBank && (
                  <FormField
                    control={form.control}
                    name="residentialOrCommercialPurpose"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Is it being used for Residential or Commercial purpose?</FormLabel>
                        <Select value={field.value || ""} onValueChange={field.onChange}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select purpose" />
                          </SelectTrigger>
                          <SelectContent>
                            {residentialOrCommercialPurposeOptions.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                )}
              </div>
            </div>

            {/* Marketability Section */}
            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Marketability</h3>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                <FormField
                  control={form.control}
                  name="marketability"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Marketability</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select marketability" />
                        </SelectTrigger>
                        <SelectContent>
                          {marketabilityOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="positiveFactors"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Positive Factors</FormLabel>
                      <Input placeholder="Enter positive factors" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="negativeFactors"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Negative Factors</FormLabel>
                      <Input placeholder="Enter negative factors" {...field} />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Area Calculation Section */}
            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Area Calculation</h3>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                <FormField
                  control={form.control}
                  name="physicalMeasuredArea"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Physical Measured Area</FormLabel>
                      <Input type="text" placeholder="Enter area (e.g., 1000 or 1,000)" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="physicalMeasuredAreaBasis"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Physical Measured Area Basis</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select basis" />
                        </SelectTrigger>
                        <SelectContent>
                          {areaBasisOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentedArea"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Documented Area</FormLabel>
                      <Input type="text" placeholder="Enter area (e.g., 1000 or 1,000)" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="documentedAreaBasis"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Documented Area Basis</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select basis" />
                        </SelectTrigger>
                        <SelectContent>
                          {areaBasisOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="approvedPlanArea"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Approved Plan Area</FormLabel>
                      <Input type="text" placeholder="Enter area (e.g., 1000 or 1,000)" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="approvedPlanAreaBasis"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Approved Plan Area Basis</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select basis" />
                        </SelectTrigger>
                        <SelectContent>
                          {areaBasisOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="builtUpArea"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Built Up Area</FormLabel>
                      <Input type="number" step="0.01" placeholder="Enter area" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="builtUpAreaBasis"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Built Up Area Basis</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select basis" />
                        </SelectTrigger>
                        <SelectContent>
                          {areaBasisOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="adoptedArea"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Adopted Area</FormLabel>
                      <Input type="number" step="0.01" placeholder="Enter area" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="adoptedAreaBasis"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Adopted Area Basis</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select basis" />
                        </SelectTrigger>
                        <SelectContent>
                          {areaBasisOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="floorSpaceIndex"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Floor Space Index</FormLabel>
                      <Input type="number" step="0.01" placeholder="Enter value" {...field} />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Rate Section */}
            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Rate</h3>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                <FormField
                  control={form.control}
                  name="rateRange"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Rate Range</FormLabel>
                      <Input type="text" placeholder="e.g. ₹5,000–₹6,000" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="adoptedRate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Adopted Rate</FormLabel>
                      <Input type="number" step="0.01" placeholder="Enter rate" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="buildingRate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Building Rate</FormLabel>
                      <Input type="number" step="0.01" placeholder="Enter rate" {...field} />
                    </FormItem>
                  )}
                />
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Land Rate</label>
                  <p className="text-xs text-muted-foreground">Adopted Rate - Building Rate</p>
                  <div className="px-3 py-2 border border-gray-300 rounded bg-gray-50 text-sm">
                    {form.watch("adoptedRate") && form.watch("buildingRate")
                      ? (
                          Number(form.watch("adoptedRate")) - Number(form.watch("buildingRate"))
                        ).toFixed(2)
                      : "—"}
                  </div>
                </div>
                {/* Insurance Value (read-only, formula-based) */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Insurance Value</label>
                  <p className="text-xs text-muted-foreground">Built Up Area × Building Rate</p>
                  <div className="px-3 py-2 border border-gray-300 rounded bg-gray-50 text-sm">
                    {form.watch("builtUpArea") && form.watch("buildingRate")
                      ? (
                          Number(form.watch("builtUpArea")) * Number(form.watch("buildingRate"))
                        ).toFixed(2)
                      : "—"}
                  </div>
                </div>
              </div>
            </div>

            {/* Details of Valuation Section */}
            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Details of Valuation</h3>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                {/* Market Value (formula-based) */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Market Value</label>
                  <p className="text-xs text-muted-foreground">Adopted Area × Adopted Rate</p>
                  <div className="px-3 py-2 border border-gray-300 rounded bg-gray-50 text-sm">
                    {form.watch("adoptedArea") && form.watch("adoptedRate")
                      ? (
                          Number(form.watch("adoptedArea")) * Number(form.watch("adoptedRate"))
                        ).toFixed(2)
                      : "—"}
                  </div>
                </div>
                <FormField
                  control={form.control}
                  name="carParkingValue"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Car Parking Value</FormLabel>
                      <Input type="number" step="0.01" placeholder="Enter value" {...field} />
                    </FormItem>
                  )}
                />
                {isUnionBank && (
                  <FormField
                    control={form.control}
                    name="otherAmount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Other amount (wardrobe, showcase, kitchen arrangements etc)</FormLabel>
                        <Input type="number" step="0.01" placeholder="Enter value" {...field} value={field.value ?? ""} />
                      </FormItem>
                    )}
                  />
                )}
                {/* Fair Market Value (formula-based) */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Fair Market Value</label>
                  <p className="text-xs text-muted-foreground">
                    {isUnionBank ? "Market Value + Other Amount + Car Parking Value" : "Market Value + Car Parking Value"}
                  </p>
                  <div className="px-3 py-2 border border-gray-300 rounded bg-gray-50 text-sm">
                    {liveFairMarketValue != null ? liveFairMarketValue.toFixed(2) : "—"}
                  </div>
                </div>
                {/* Realizable Value (formula-based) */}
                <FormField
                  control={form.control}
                  name="realizableValuePercent"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Realizable Value Percentage</FormLabel>
                      <Input type="number" min="50" max="100" step="0.01" placeholder="95" {...field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Realizable Value</label>
                  <p className="text-xs text-muted-foreground">Fair Market Value × entered percentage</p>
                  <div className="px-3 py-2 border border-gray-300 rounded bg-gray-50 text-sm">
                    {liveFairMarketValue != null && form.watch("realizableValuePercent")
                      ? (liveFairMarketValue * Number(form.watch("realizableValuePercent")) / 100).toFixed(2)
                      : "—"}
                  </div>
                </div>
                {/* Distress Value (formula-based) */}
                <FormField
                  control={form.control}
                  name="distressValuePercent"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Distress Value Percentage</FormLabel>
                      <Input type="number" min="50" max="100" step="0.01" placeholder="80" {...field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Distress Value</label>
                  <p className="text-xs text-muted-foreground">Fair Market Value × entered percentage</p>
                  <div className="px-3 py-2 border border-gray-300 rounded bg-gray-50 text-sm">
                    {liveFairMarketValue != null && form.watch("distressValuePercent")
                      ? (liveFairMarketValue * Number(form.watch("distressValuePercent")) / 100).toFixed(2)
                      : "—"}
                  </div>
                </div>
                <FormField
                  control={form.control}
                  name="govtReadyReckonerRatePerSqMtr"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Govt. Ready Reckoner Rate (Per Sq.Mtr.)</FormLabel>
                      <Input type="number" step="0.01" placeholder="Enter rate" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="govtReadyReckonerRatePerSqFt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Govt. Ready Reckoner Rate (Per Sq.Ft.)</FormLabel>
                      <p className="text-xs text-muted-foreground">Auto: Rate per Sq.Mtr. ÷ 10.7641</p>
                      <Input type="number" step="0.01" placeholder="Auto-calculated" readOnly {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="govtValue"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Govt. Value *</FormLabel>
                      <p className="text-xs text-muted-foreground">Adopted Area × Govt. Ready Reckoner Rate</p>
                      <Input type="number" step="0.01" placeholder="Enter government value" {...field} />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="rentRangePerMonth"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Rent Range Per month</FormLabel>
                      <Input type="text" placeholder="e.g. ₹25,000–₹30,000" {...field} />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Remarks Section */}
            <div className="border-b-2 border-gray-200 pb-6">
              <h3 className="font-semibold text-base mb-4">Remarks</h3>
              <FormField
                control={form.control}
                name="remarks"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Remarks</FormLabel>
                    <textarea
                      placeholder="Enter any remarks or notes"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      rows={4}
                      {...field}
                    />
                  </FormItem>
                )}
              />
            </div>

            <div className="flex gap-2 justify-end pt-4">
              <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Submitting..." : "Submit Valuation"}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
