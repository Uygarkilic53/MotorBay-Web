import { BodyPartCondition, CarBodyPartId } from "../enums/body-part-condition.js";
import { BodyType } from "../enums/body-type.js";

export interface CarBodyPartDefinition {
  id: CarBodyPartId;
  label: string;
  shortLabel: string;
  side: "front" | "center" | "rear" | "left" | "right";
}

const STANDARD_LEFT_RIGHT_PARTS: CarBodyPartDefinition[] = [
  {
    id: CarBodyPartId.FRONT_LEFT_FENDER,
    label: "Front Left Fender",
    shortLabel: "FL Fender",
    side: "left",
  },
  {
    id: CarBodyPartId.FRONT_LEFT_DOOR,
    label: "Front Left Door",
    shortLabel: "FL Door",
    side: "left",
  },
  {
    id: CarBodyPartId.REAR_LEFT_DOOR,
    label: "Rear Left Door",
    shortLabel: "RL Door",
    side: "left",
  },
  {
    id: CarBodyPartId.REAR_LEFT_FENDER,
    label: "Rear Left Fender",
    shortLabel: "RL Fender",
    side: "left",
  },
  {
    id: CarBodyPartId.FRONT_RIGHT_FENDER,
    label: "Front Right Fender",
    shortLabel: "FR Fender",
    side: "right",
  },
  {
    id: CarBodyPartId.FRONT_RIGHT_DOOR,
    label: "Front Right Door",
    shortLabel: "FR Door",
    side: "right",
  },
  {
    id: CarBodyPartId.REAR_RIGHT_DOOR,
    label: "Rear Right Door",
    shortLabel: "RR Door",
    side: "right",
  },
  {
    id: CarBodyPartId.REAR_RIGHT_FENDER,
    label: "Rear Right Fender",
    shortLabel: "RR Fender",
    side: "right",
  },
];

const BODY_PARTS_BY_TYPE: Record<BodyType, CarBodyPartDefinition[]> = {
  [BodyType.SEDAN]: [
    { id: CarBodyPartId.FRONT_BUMPER, label: "Front Bumper", shortLabel: "F. Bumper", side: "front" },
    { id: CarBodyPartId.HOOD, label: "Hood", shortLabel: "Hood", side: "front" },
    { id: CarBodyPartId.ROOF, label: "Roof", shortLabel: "Roof", side: "center" },
    { id: CarBodyPartId.TRUNK, label: "Trunk Lid", shortLabel: "Trunk", side: "rear" },
    { id: CarBodyPartId.REAR_BUMPER, label: "Rear Bumper", shortLabel: "R. Bumper", side: "rear" },
    ...STANDARD_LEFT_RIGHT_PARTS,
  ],
  [BodyType.HATCHBACK]: [
    { id: CarBodyPartId.FRONT_BUMPER, label: "Front Bumper", shortLabel: "F. Bumper", side: "front" },
    { id: CarBodyPartId.HOOD, label: "Hood", shortLabel: "Hood", side: "front" },
    { id: CarBodyPartId.ROOF, label: "Roof", shortLabel: "Roof", side: "center" },
    { id: CarBodyPartId.TRUNK, label: "Hatch / Tailgate", shortLabel: "Hatch", side: "rear" },
    { id: CarBodyPartId.REAR_BUMPER, label: "Rear Bumper", shortLabel: "R. Bumper", side: "rear" },
    ...STANDARD_LEFT_RIGHT_PARTS,
  ],
  [BodyType.SUV]: [
    { id: CarBodyPartId.FRONT_BUMPER, label: "Front Bumper", shortLabel: "F. Bumper", side: "front" },
    { id: CarBodyPartId.HOOD, label: "Hood", shortLabel: "Hood", side: "front" },
    { id: CarBodyPartId.ROOF, label: "Roof", shortLabel: "Roof", side: "center" },
    { id: CarBodyPartId.TRUNK, label: "Tailgate", shortLabel: "Tailgate", side: "rear" },
    { id: CarBodyPartId.REAR_BUMPER, label: "Rear Bumper", shortLabel: "R. Bumper", side: "rear" },
    ...STANDARD_LEFT_RIGHT_PARTS,
  ],
  [BodyType.STATION_WAGON]: [
    { id: CarBodyPartId.FRONT_BUMPER, label: "Front Bumper", shortLabel: "F. Bumper", side: "front" },
    { id: CarBodyPartId.HOOD, label: "Hood", shortLabel: "Hood", side: "front" },
    { id: CarBodyPartId.ROOF, label: "Roof", shortLabel: "Roof", side: "center" },
    { id: CarBodyPartId.TRUNK, label: "Tailgate", shortLabel: "Tailgate", side: "rear" },
    { id: CarBodyPartId.REAR_BUMPER, label: "Rear Bumper", shortLabel: "R. Bumper", side: "rear" },
    ...STANDARD_LEFT_RIGHT_PARTS,
  ],
  [BodyType.COUPE]: [
    { id: CarBodyPartId.FRONT_BUMPER, label: "Front Bumper", shortLabel: "F. Bumper", side: "front" },
    { id: CarBodyPartId.HOOD, label: "Hood", shortLabel: "Hood", side: "front" },
    { id: CarBodyPartId.ROOF, label: "Roof", shortLabel: "Roof", side: "center" },
    { id: CarBodyPartId.TRUNK, label: "Trunk Lid", shortLabel: "Trunk", side: "rear" },
    { id: CarBodyPartId.REAR_BUMPER, label: "Rear Bumper", shortLabel: "R. Bumper", side: "rear" },
    { id: CarBodyPartId.FRONT_LEFT_FENDER, label: "Front Left Fender", shortLabel: "FL Fender", side: "left" },
    { id: CarBodyPartId.FRONT_LEFT_DOOR, label: "Front Left Door", shortLabel: "FL Door", side: "left" },
    { id: CarBodyPartId.REAR_LEFT_FENDER, label: "Rear Left Quarter", shortLabel: "RL Quarter", side: "left" },
    { id: CarBodyPartId.FRONT_RIGHT_FENDER, label: "Front Right Fender", shortLabel: "FR Fender", side: "right" },
    { id: CarBodyPartId.FRONT_RIGHT_DOOR, label: "Front Right Door", shortLabel: "FR Door", side: "right" },
    { id: CarBodyPartId.REAR_RIGHT_FENDER, label: "Rear Right Quarter", shortLabel: "RR Quarter", side: "right" },
  ],
  [BodyType.PICKUP]: [
    { id: CarBodyPartId.FRONT_BUMPER, label: "Front Bumper", shortLabel: "F. Bumper", side: "front" },
    { id: CarBodyPartId.HOOD, label: "Hood", shortLabel: "Hood", side: "front" },
    { id: CarBodyPartId.ROOF, label: "Cab Roof", shortLabel: "Cab Roof", side: "center" },
    { id: CarBodyPartId.CARGO_BED, label: "Cargo Bed", shortLabel: "Cargo Bed", side: "rear" },
    { id: CarBodyPartId.TAILGATE, label: "Tailgate", shortLabel: "Tailgate", side: "rear" },
    { id: CarBodyPartId.REAR_BUMPER, label: "Rear Bumper", shortLabel: "R. Bumper", side: "rear" },
    { id: CarBodyPartId.FRONT_LEFT_FENDER, label: "Front Left Fender", shortLabel: "FL Fender", side: "left" },
    { id: CarBodyPartId.FRONT_LEFT_DOOR, label: "Front Left Door", shortLabel: "FL Door", side: "left" },
    { id: CarBodyPartId.REAR_LEFT_DOOR, label: "Rear Left Door", shortLabel: "RL Door", side: "left" },
    { id: CarBodyPartId.REAR_LEFT_FENDER, label: "Left Bed Side", shortLabel: "L. Bed Side", side: "left" },
    { id: CarBodyPartId.FRONT_RIGHT_FENDER, label: "Front Right Fender", shortLabel: "FR Fender", side: "right" },
    { id: CarBodyPartId.FRONT_RIGHT_DOOR, label: "Front Right Door", shortLabel: "FR Door", side: "right" },
    { id: CarBodyPartId.REAR_RIGHT_DOOR, label: "Rear Right Door", shortLabel: "RR Door", side: "right" },
    { id: CarBodyPartId.REAR_RIGHT_FENDER, label: "Right Bed Side", shortLabel: "R. Bed Side", side: "right" },
  ],
};

export function getBodyPartsForBodyType(bodyType: BodyType): CarBodyPartDefinition[] {
  return BODY_PARTS_BY_TYPE[bodyType] ?? BODY_PARTS_BY_TYPE[BodyType.SEDAN];
}

export function getBodyPartLabel(bodyType: BodyType, partId: CarBodyPartId): string {
  const parts = getBodyPartsForBodyType(bodyType);
  const found = parts.find((part) => part.id === partId);
  if (found) {
    return found.label;
  }

  return partId
    .split("_")
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(" ");
}

export function deriveLegacyDamageLists(
  bodyType: BodyType,
  parts: Record<string, { condition: BodyPartCondition; comment?: string }>,
): { paintedParts: string[]; replacedParts: string[] } {
  const paintedParts: string[] = [];
  const replacedParts: string[] = [];
  const validParts = getBodyPartsForBodyType(bodyType);

  for (const part of validParts) {
    const entry = parts[part.id];
    if (!entry) continue;
    if (entry.condition === BodyPartCondition.PAINTED) {
      paintedParts.push(part.label);
    } else if (entry.condition === BodyPartCondition.LOCALLY_PAINTED) {
      paintedParts.push(`${part.label} (Locally Painted)`);
    } else if (entry.condition === BodyPartCondition.REPLACED) {
      replacedParts.push(part.label);
    }
  }

  return { paintedParts, replacedParts };
}
