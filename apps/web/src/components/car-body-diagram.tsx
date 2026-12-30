"use client";

import type { KeyboardEvent } from "react";
import {
  BodyPartCondition,
  BodyType,
  CarBodyPartId,
  type BodyPartDamageEntry,
} from "@repo/shared";
import {
  BODY_PART_CONDITION_ORDER,
  getBodyPartConditionMeta,
  getLocalizedBodyPartsForBodyType,
} from "@/lib/damage";
import { useAuth, useI18n } from "@/providers/auth-provider";
import { ThemePreference } from "@repo/shared";

interface PanelShape {
  d: string;
  labelX: number;
  labelY: number;
}

type BodyLayout = Record<string, PanelShape>;

/**
 * Top-down exploded car schematics oriented with FRONT at top (y=0),
 * REAR at bottom (y=480), LEFT side on left (x=0..100), RIGHT side on right (x=200..300).
 * ViewBox is 0 0 300 480.
 */
const SEDAN_LAYOUT: BodyLayout = {
  [CarBodyPartId.FRONT_BUMPER]: {
    d: "M 92,34 Q 150,12 208,34 Q 214,38 212,52 L 198,64 Q 150,52 102,64 L 88,52 Q 86,38 92,34 Z",
    labelX: 150,
    labelY: 42,
  },
  [CarBodyPartId.HOOD]: {
    d: "M 103,69 Q 150,57 197,69 L 194,154 Q 150,145 106,154 Z",
    labelX: 150,
    labelY: 112,
  },
  [CarBodyPartId.ROOF]: {
    d: "M 107,204 Q 150,196 193,204 L 192,302 Q 150,310 108,302 Z",
    labelX: 150,
    labelY: 254,
  },
  [CarBodyPartId.TRUNK]: {
    d: "M 105,348 Q 150,356 195,348 L 199,412 Q 150,424 101,412 Z",
    labelX: 150,
    labelY: 382,
  },
  [CarBodyPartId.REAR_BUMPER]: {
    d: "M 99,417 Q 150,429 201,417 L 212,428 Q 214,442 206,447 Q 150,466 94,447 Q 86,442 88,428 Z",
    labelX: 150,
    labelY: 438,
  },
  // Left side panels (exploded outward clearly for effortless clicking)
  [CarBodyPartId.FRONT_LEFT_FENDER]: {
    d: "M 40,76 L 94,69 L 94,160 L 40,156 Q 32,116 40,76 Z",
    labelX: 66,
    labelY: 115,
  },
  [CarBodyPartId.FRONT_LEFT_DOOR]: {
    d: "M 36,166 L 94,166 L 94,250 L 36,250 Q 30,208 36,166 Z",
    labelX: 64,
    labelY: 208,
  },
  [CarBodyPartId.REAR_LEFT_DOOR]: {
    d: "M 36,256 L 94,256 L 94,336 L 38,332 Q 30,294 36,256 Z",
    labelX: 64,
    labelY: 296,
  },
  [CarBodyPartId.REAR_LEFT_FENDER]: {
    d: "M 42,340 L 94,342 L 94,414 L 46,408 Q 34,376 42,340 Z",
    labelX: 68,
    labelY: 377,
  },
  // Right side panels
  [CarBodyPartId.FRONT_RIGHT_FENDER]: {
    d: "M 206,69 L 260,76 Q 268,116 260,156 L 206,160 Z",
    labelX: 234,
    labelY: 115,
  },
  [CarBodyPartId.FRONT_RIGHT_DOOR]: {
    d: "M 206,166 L 264,166 Q 270,208 264,250 L 206,250 Z",
    labelX: 236,
    labelY: 208,
  },
  [CarBodyPartId.REAR_RIGHT_DOOR]: {
    d: "M 206,256 L 264,256 Q 270,294 262,332 L 206,336 Z",
    labelX: 236,
    labelY: 296,
  },
  [CarBodyPartId.REAR_RIGHT_FENDER]: {
    d: "M 206,342 L 258,340 Q 266,376 254,408 L 206,414 Z",
    labelX: 232,
    labelY: 377,
  },
};

const HATCHBACK_LAYOUT: BodyLayout = {
  ...SEDAN_LAYOUT,
  [CarBodyPartId.HOOD]: {
    d: "M 103,72 Q 150,60 197,72 L 194,148 Q 150,140 106,148 Z",
    labelX: 150,
    labelY: 110,
  },
  [CarBodyPartId.ROOF]: {
    d: "M 106,196 Q 150,188 194,196 L 194,334 Q 150,342 106,334 Z",
    labelX: 150,
    labelY: 266,
  },
  [CarBodyPartId.TRUNK]: {
    d: "M 104,370 Q 150,378 196,370 L 200,410 Q 150,420 100,410 Z",
    labelX: 150,
    labelY: 393,
  },
  [CarBodyPartId.REAR_BUMPER]: {
    d: "M 98,415 Q 150,425 202,415 L 210,426 Q 212,438 204,444 Q 150,458 96,444 Q 88,438 90,426 Z",
    labelX: 150,
    labelY: 434,
  },
};

const SUV_LAYOUT: BodyLayout = {
  [CarBodyPartId.FRONT_BUMPER]: {
    d: "M 86,30 Q 150,10 214,30 Q 222,36 220,52 L 204,64 Q 150,53 96,64 L 80,52 Q 78,36 86,30 Z",
    labelX: 150,
    labelY: 40,
  },
  [CarBodyPartId.HOOD]: {
    d: "M 98,68 Q 150,58 202,68 L 200,152 Q 150,144 100,152 Z",
    labelX: 150,
    labelY: 110,
  },
  [CarBodyPartId.ROOF]: {
    d: "M 99,198 Q 150,190 201,198 L 201,356 Q 150,364 99,356 Z",
    labelX: 150,
    labelY: 278,
  },
  [CarBodyPartId.TRUNK]: {
    d: "M 100,384 Q 150,392 200,384 L 204,414 Q 150,423 96,414 Z",
    labelX: 150,
    labelY: 402,
  },
  [CarBodyPartId.REAR_BUMPER]: {
    d: "M 93,418 Q 150,428 207,418 L 218,430 Q 220,444 210,450 Q 150,466 90,450 Q 80,444 82,430 Z",
    labelX: 150,
    labelY: 439,
  },
  [CarBodyPartId.FRONT_LEFT_FENDER]: {
    d: "M 32,72 L 88,68 L 88,158 L 32,154 Q 24,113 32,72 Z",
    labelX: 60,
    labelY: 114,
  },
  [CarBodyPartId.FRONT_LEFT_DOOR]: {
    d: "M 28,164 L 88,164 L 88,258 L 28,258 Q 22,211 28,164 Z",
    labelX: 58,
    labelY: 211,
  },
  [CarBodyPartId.REAR_LEFT_DOOR]: {
    d: "M 28,264 L 88,264 L 88,350 L 30,348 Q 22,306 28,264 Z",
    labelX: 58,
    labelY: 307,
  },
  [CarBodyPartId.REAR_LEFT_FENDER]: {
    d: "M 34,356 L 88,356 L 88,416 L 38,412 Q 26,386 34,356 Z",
    labelX: 60,
    labelY: 386,
  },
  [CarBodyPartId.FRONT_RIGHT_FENDER]: {
    d: "M 212,68 L 268,72 Q 276,113 268,154 L 212,158 Z",
    labelX: 240,
    labelY: 114,
  },
  [CarBodyPartId.FRONT_RIGHT_DOOR]: {
    d: "M 212,164 L 272,164 Q 278,211 272,258 L 212,258 Z",
    labelX: 242,
    labelY: 211,
  },
  [CarBodyPartId.REAR_RIGHT_DOOR]: {
    d: "M 212,264 L 272,264 Q 278,306 270,348 L 212,350 Z",
    labelX: 242,
    labelY: 307,
  },
  [CarBodyPartId.REAR_RIGHT_FENDER]: {
    d: "M 212,356 L 266,356 Q 274,386 262,412 L 212,416 Z",
    labelX: 240,
    labelY: 386,
  },
};

const STATION_WAGON_LAYOUT: BodyLayout = {
  ...SEDAN_LAYOUT,
  [CarBodyPartId.ROOF]: {
    d: "M 106,200 Q 150,192 194,200 L 194,356 Q 150,364 106,356 Z",
    labelX: 150,
    labelY: 278,
  },
  [CarBodyPartId.TRUNK]: {
    d: "M 104,384 Q 150,392 196,384 L 200,414 Q 150,424 100,414 Z",
    labelX: 150,
    labelY: 402,
  },
  [CarBodyPartId.REAR_LEFT_DOOR]: {
    d: "M 36,256 L 94,256 L 94,344 L 38,342 Q 30,299 36,256 Z",
    labelX: 64,
    labelY: 300,
  },
  [CarBodyPartId.REAR_LEFT_FENDER]: {
    d: "M 42,348 L 94,350 L 94,416 L 46,410 Q 34,380 42,348 Z",
    labelX: 68,
    labelY: 382,
  },
  [CarBodyPartId.REAR_RIGHT_DOOR]: {
    d: "M 206,256 L 264,256 Q 270,299 262,342 L 206,344 Z",
    labelX: 236,
    labelY: 300,
  },
  [CarBodyPartId.REAR_RIGHT_FENDER]: {
    d: "M 206,350 L 258,348 Q 266,380 254,410 L 206,416 Z",
    labelX: 232,
    labelY: 382,
  },
};

const COUPE_LAYOUT: BodyLayout = {
  [CarBodyPartId.FRONT_BUMPER]: {
    d: "M 92,36 Q 150,12 208,36 Q 214,42 212,56 L 198,68 Q 150,56 102,68 L 88,56 Q 86,42 92,36 Z",
    labelX: 150,
    labelY: 44,
  },
  [CarBodyPartId.HOOD]: {
    d: "M 103,74 Q 150,62 197,74 L 193,172 Q 150,162 107,172 Z",
    labelX: 150,
    labelY: 122,
  },
  [CarBodyPartId.ROOF]: {
    d: "M 108,220 Q 150,212 192,220 L 190,308 Q 150,316 110,308 Z",
    labelX: 150,
    labelY: 264,
  },
  [CarBodyPartId.TRUNK]: {
    d: "M 106,354 Q 150,362 194,354 L 198,412 Q 150,424 102,412 Z",
    labelX: 150,
    labelY: 386,
  },
  [CarBodyPartId.REAR_BUMPER]: {
    d: "M 98,417 Q 150,429 202,417 L 212,428 Q 214,442 206,447 Q 150,466 94,447 Q 86,442 88,428 Z",
    labelX: 150,
    labelY: 438,
  },
  [CarBodyPartId.FRONT_LEFT_FENDER]: {
    d: "M 42,80 L 94,74 L 94,174 L 40,170 Q 32,126 42,80 Z",
    labelX: 66,
    labelY: 125,
  },
  [CarBodyPartId.FRONT_LEFT_DOOR]: {
    d: "M 36,180 L 94,180 L 94,306 L 38,302 Q 28,242 36,180 Z",
    labelX: 64,
    labelY: 242,
  },
  [CarBodyPartId.REAR_LEFT_FENDER]: {
    d: "M 40,312 L 94,314 L 94,414 L 46,408 Q 30,362 40,312 Z",
    labelX: 66,
    labelY: 363,
  },
  [CarBodyPartId.FRONT_RIGHT_FENDER]: {
    d: "M 206,74 L 258,80 Q 268,126 260,170 L 206,174 Z",
    labelX: 234,
    labelY: 125,
  },
  [CarBodyPartId.FRONT_RIGHT_DOOR]: {
    d: "M 206,180 L 264,180 Q 272,242 262,302 L 206,306 Z",
    labelX: 236,
    labelY: 242,
  },
  [CarBodyPartId.REAR_RIGHT_FENDER]: {
    d: "M 206,314 L 260,312 Q 270,362 254,408 L 206,414 Z",
    labelX: 234,
    labelY: 363,
  },
};

const PICKUP_LAYOUT: BodyLayout = {
  [CarBodyPartId.FRONT_BUMPER]: {
    d: "M 86,28 Q 150,12 214,28 Q 222,34 220,48 L 204,60 Q 150,50 96,60 L 80,48 Q 78,34 86,28 Z",
    labelX: 150,
    labelY: 38,
  },
  [CarBodyPartId.HOOD]: {
    d: "M 98,64 Q 150,54 202,64 L 200,144 Q 150,136 100,144 Z",
    labelX: 150,
    labelY: 104,
  },
  [CarBodyPartId.ROOF]: {
    d: "M 100,186 Q 150,178 200,186 L 200,268 Q 150,274 100,268 Z",
    labelX: 150,
    labelY: 228,
  },
  [CarBodyPartId.CARGO_BED]: {
    d: "M 98,286 L 202,286 L 202,396 L 98,396 Z",
    labelX: 150,
    labelY: 342,
  },
  [CarBodyPartId.TAILGATE]: {
    d: "M 96,401 L 204,401 L 204,420 L 96,420 Z",
    labelX: 150,
    labelY: 411,
  },
  [CarBodyPartId.REAR_BUMPER]: {
    d: "M 86,425 L 214,425 Q 220,434 214,446 L 86,446 Q 80,434 86,425 Z",
    labelX: 150,
    labelY: 436,
  },
  [CarBodyPartId.FRONT_LEFT_FENDER]: {
    d: "M 32,68 L 88,64 L 88,150 L 32,146 Q 24,108 32,68 Z",
    labelX: 60,
    labelY: 108,
  },
  [CarBodyPartId.FRONT_LEFT_DOOR]: {
    d: "M 28,156 L 88,156 L 88,218 L 28,218 Z",
    labelX: 58,
    labelY: 187,
  },
  [CarBodyPartId.REAR_LEFT_DOOR]: {
    d: "M 28,224 L 88,224 L 88,278 L 28,278 Z",
    labelX: 58,
    labelY: 251,
  },
  [CarBodyPartId.REAR_LEFT_FENDER]: {
    d: "M 28,286 L 88,286 L 88,418 L 32,416 Q 26,352 28,286 Z",
    labelX: 58,
    labelY: 352,
  },
  [CarBodyPartId.FRONT_RIGHT_FENDER]: {
    d: "M 212,64 L 268,68 Q 276,108 268,146 L 212,150 Z",
    labelX: 240,
    labelY: 108,
  },
  [CarBodyPartId.FRONT_RIGHT_DOOR]: {
    d: "M 212,156 L 272,156 L 272,218 L 212,218 Z",
    labelX: 242,
    labelY: 187,
  },
  [CarBodyPartId.REAR_RIGHT_DOOR]: {
    d: "M 212,224 L 272,224 L 272,278 L 212,278 Z",
    labelX: 242,
    labelY: 251,
  },
  [CarBodyPartId.REAR_RIGHT_FENDER]: {
    d: "M 212,286 L 272,286 Q 274,352 268,416 L 212,418 Z",
    labelX: 242,
    labelY: 352,
  },
};

const LAYOUT_BY_BODY_TYPE: Record<BodyType, BodyLayout> = {
  [BodyType.SEDAN]: SEDAN_LAYOUT,
  [BodyType.HATCHBACK]: HATCHBACK_LAYOUT,
  [BodyType.SUV]: SUV_LAYOUT,
  [BodyType.STATION_WAGON]: STATION_WAGON_LAYOUT,
  [BodyType.COUPE]: COUPE_LAYOUT,
  [BodyType.PICKUP]: PICKUP_LAYOUT,
};

function GlassDetails({ bodyType, isDark }: { bodyType: BodyType; isDark: boolean }) {
  const glassFill = isDark ? "#0F172A" : "#CBD5E1";
  const glassStroke = isDark ? "#475569" : "#94A3B8";
  const railStroke = isDark ? "#64748B" : "#94A3B8";

  if (bodyType === BodyType.PICKUP) {
    return (
      <g pointerEvents="none">
        {/* Windshield */}
        <path
          d="M 103,149 Q 150,141 197,149 L 198,181 Q 150,174 102,181 Z"
          fill={glassFill}
          stroke={glassStroke}
          strokeWidth={1.2}
        />
        {/* Rear cab glass */}
        <rect
          x="104"
          y="273"
          width="92"
          height="8"
          rx="3"
          fill={glassFill}
          stroke={glassStroke}
          strokeWidth={1}
        />
        {/* Cargo bed floor slats */}
        <line x1="120" y1="296" x2="120" y2="386" stroke={railStroke} strokeWidth={1.2} strokeDasharray="3 3" opacity={0.45} />
        <line x1="140" y1="296" x2="140" y2="386" stroke={railStroke} strokeWidth={1.2} strokeDasharray="3 3" opacity={0.45} />
        <line x1="160" y1="296" x2="160" y2="386" stroke={railStroke} strokeWidth={1.2} strokeDasharray="3 3" opacity={0.45} />
        <line x1="180" y1="296" x2="180" y2="386" stroke={railStroke} strokeWidth={1.2} strokeDasharray="3 3" opacity={0.45} />
      </g>
    );
  }

  const rearWindowPath =
    bodyType === BodyType.HATCHBACK
      ? "M 107,339 Q 150,346 193,339 L 195,365 Q 150,373 105,365 Z"
      : bodyType === BodyType.SUV
        ? "M 101,361 Q 150,368 199,361 L 199,379 Q 150,386 101,379 Z"
        : bodyType === BodyType.STATION_WAGON
          ? "M 107,361 Q 150,368 193,361 L 195,379 Q 150,386 105,379 Z"
          : bodyType === BodyType.COUPE
            ? "M 111,313 Q 150,320 189,313 L 193,349 Q 150,357 107,349 Z"
            : "M 109,307 Q 150,314 191,307 L 194,343 Q 150,351 106,343 Z";

  const windshieldPath =
    bodyType === BodyType.COUPE
      ? "M 108,177 Q 150,168 192,177 L 191,215 Q 150,208 109,215 Z"
      : bodyType === BodyType.SUV
        ? "M 101,157 Q 150,150 199,157 L 200,193 Q 150,186 100,193 Z"
        : bodyType === BodyType.HATCHBACK
          ? "M 107,153 Q 150,146 193,153 L 193,191 Q 150,184 107,191 Z"
          : "M 107,159 Q 150,151 193,159 L 192,199 Q 150,192 108,199 Z";

  return (
    <g pointerEvents="none">
      <path d={windshieldPath} fill={glassFill} stroke={glassStroke} strokeWidth={1.2} />
      <path d={rearWindowPath} fill={glassFill} stroke={glassStroke} strokeWidth={1.2} />
      {(bodyType === BodyType.SUV || bodyType === BodyType.STATION_WAGON) && (
        <>
          <line x1={bodyType === BodyType.SUV ? 109 : 114} y1="210" x2={bodyType === BodyType.SUV ? 109 : 114} y2="346" stroke={railStroke} strokeWidth={2} strokeLinecap="round" opacity={0.4} />
          <line x1={bodyType === BodyType.SUV ? 191 : 186} y1="210" x2={bodyType === BodyType.SUV ? 191 : 186} y2="346" stroke={railStroke} strokeWidth={2} strokeLinecap="round" opacity={0.4} />
        </>
      )}
    </g>
  );
}

interface CarBodyDiagramProps {
  bodyType: BodyType;
  parts: Record<string, BodyPartDamageEntry>;
  selectedPartId?: CarBodyPartId | null;
  onSelectPart?: (partId: CarBodyPartId) => void;
  interactive?: boolean;
  compact?: boolean;
}

export function CarBodyDiagram({
  bodyType,
  parts,
  selectedPartId = null,
  onSelectPart,
  interactive = true,
  compact = false,
}: CarBodyDiagramProps) {
  const { theme } = useAuth();
  const { language, dict } = useI18n();
  const isDark = theme === ThemePreference.DARK;

  const layout = LAYOUT_BY_BODY_TYPE[bodyType] ?? SEDAN_LAYOUT;
  const partDefs = getLocalizedBodyPartsForBodyType(bodyType, language);
  const mirrorY = bodyType === BodyType.COUPE ? 192 : 174;
  const wheelFill = isDark ? "#0F172A" : "#334155";
  const wheelStroke = isDark ? "#334155" : "#1E293B";
  const headlightFill = isDark ? "#FEF08A" : "#FDE047";
  const taillightFill = "#EF4444";
  const axisColor = isDark ? "#64748B" : "#94A3B8";

  function handleKeyDown(
    event: KeyboardEvent<SVGGElement>,
    partId: CarBodyPartId,
  ) {
    if (!interactive || !onSelectPart) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelectPart(partId);
    }
  }

  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1120] ${
        compact ? "p-3" : "p-4 sm:p-5"
      }`}
    >
      <svg
        viewBox="0 0 300 480"
        className={`w-full select-none ${compact ? "max-w-[210px]" : "max-w-[290px] sm:max-w-[310px]"}`}
        role="img"
        aria-label={`${bodyType.replace("_", " ")} car body damage diagram`}
      >
        <defs>
          <filter id="selected-panel-glow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#2563EB" floodOpacity="0.65" />
          </filter>
        </defs>

        {/* Directional Labels */}
        <text
          x="150"
          y="13"
          textAnchor="middle"
          fontSize="9"
          fontWeight="700"
          letterSpacing="1.5"
          fill={axisColor}
        >
          {dict.damage.frontLabel}
        </text>
        <text
          x="150"
          y="474"
          textAnchor="middle"
          fontSize="9"
          fontWeight="700"
          letterSpacing="1.5"
          fill={axisColor}
        >
          {dict.damage.rearLabel}
        </text>
        <text
          x="10"
          y="240"
          textAnchor="middle"
          fontSize="8.5"
          fontWeight="700"
          letterSpacing="1.5"
          fill={axisColor}
          transform="rotate(-90 10 240)"
        >
          {dict.damage.leftLabel}
        </text>
        <text
          x="290"
          y="240"
          textAnchor="middle"
          fontSize="8.5"
          fontWeight="700"
          letterSpacing="1.5"
          fill={axisColor}
          transform="rotate(90 290 240)"
        >
          {dict.damage.rightLabel}
        </text>

        {/* Subtle chassis silhouette outline behind panels */}
        <rect
          x={bodyType === BodyType.SUV || bodyType === BodyType.PICKUP ? 86 : 94}
          y="48"
          width={bodyType === BodyType.SUV || bodyType === BodyType.PICKUP ? 128 : 112}
          height="382"
          rx="28"
          fill={isDark ? "#0F172A" : "#E2E8F0"}
          opacity={0.45}
          pointerEvents="none"
        />

        {/* Wheels (decorative) */}
        <g pointerEvents="none">
          <rect x="76" y="88" width="12" height="50" rx="5" fill={wheelFill} stroke={wheelStroke} strokeWidth={1} opacity={0.45} />
          <rect x="212" y="88" width="12" height="50" rx="5" fill={wheelFill} stroke={wheelStroke} strokeWidth={1} opacity={0.45} />
          <rect x="76" y="346" width="12" height="50" rx="5" fill={wheelFill} stroke={wheelStroke} strokeWidth={1} opacity={0.45} />
          <rect x="212" y="346" width="12" height="50" rx="5" fill={wheelFill} stroke={wheelStroke} strokeWidth={1} opacity={0.45} />
        </g>

        {/* Side mirrors (decorative) */}
        <g pointerEvents="none">
          <ellipse cx="90" cy={mirrorY} rx="6" ry="9" fill={isDark ? "#334155" : "#94A3B8"} opacity={0.7} />
          <ellipse cx="210" cy={mirrorY} rx="6" ry="9" fill={isDark ? "#334155" : "#94A3B8"} opacity={0.7} />
        </g>

        {/* Glass & Body-specific decorative cues */}
        <GlassDetails bodyType={bodyType} isDark={isDark} />

        {/* Interactive Body Panels */}
        {partDefs.map((part) => {
          const shape = layout[part.id];
          if (!shape) return null;

          const entry = parts[part.id];
          const condition = entry?.condition ?? BodyPartCondition.ORIGINAL;
          const comment = entry?.comment?.trim() ?? "";
          const meta = getBodyPartConditionMeta(condition, language);
          const isSelected = selectedPartId === part.id;

          const fill = isDark ? meta.svgFillDark : meta.svgFillLight;
          const stroke = isSelected
            ? isDark
              ? "#FFFFFF"
              : "#0F172A"
            : isDark
              ? meta.svgStrokeDark
              : meta.svgStrokeLight;

          return (
            <g
              key={part.id}
              data-part-id={part.id}
              data-condition={condition}
              role={interactive && onSelectPart ? "button" : undefined}
              tabIndex={interactive && onSelectPart ? 0 : undefined}
              aria-label={`${part.label}: ${meta.label}${comment ? ` — ${comment}` : ""}`}
              aria-pressed={interactive && onSelectPart ? isSelected : undefined}
              onClick={
                interactive && onSelectPart
                  ? () => onSelectPart(part.id)
                  : undefined
              }
              onKeyDown={(e) => handleKeyDown(e, part.id)}
              className={
                interactive && onSelectPart
                  ? "cursor-pointer outline-none transition-opacity hover:opacity-90"
                  : ""
              }
              filter={isSelected ? "url(#selected-panel-glow)" : undefined}
            >
              <title>
                {`${part.label} — ${meta.label}${comment ? `\nNote: ${comment}` : ""}`}
              </title>
              <path
                d={shape.d}
                fill={fill}
                stroke={stroke}
                strokeWidth={isSelected ? 3 : 1.5}
                strokeLinejoin="round"
              />
              {/* Comment indicator dot */}
              {comment.length > 0 && (
                <g pointerEvents="none">
                  <circle
                    cx={shape.labelX}
                    cy={shape.labelY}
                    r={compact ? 5 : 6.5}
                    fill="#FFFFFF"
                    stroke={isDark ? "#0F172A" : "#1E293B"}
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={shape.labelX}
                    cy={shape.labelY}
                    r={compact ? 2.2 : 2.8}
                    fill={isDark ? meta.svgFillDark : meta.svgFillLight}
                  />
                </g>
              )}
            </g>
          );
        })}

        {/* Headlights & Taillights accents (decorative, placed subtly on bumpers) */}
        <g pointerEvents="none" opacity={0.85}>
          <path d="M 96,35 Q 108,28 118,32 L 114,39 Q 104,37 96,39 Z" fill={headlightFill} />
          <path d="M 204,35 Q 192,28 182,32 L 186,39 Q 196,37 204,39 Z" fill={headlightFill} />
          <rect x="98" y="428" width="22" height="5" rx="2.5" fill={taillightFill} opacity={0.8} />
          <rect x="180" y="428" width="22" height="5" rx="2.5" fill={taillightFill} opacity={0.8} />
        </g>
      </svg>
    </div>
  );
}

interface BodyConditionLegendProps {
  compact?: boolean;
}

export function BodyConditionLegend({ compact = false }: BodyConditionLegendProps) {
  const { language } = useI18n();
  return (
    <div
      className={`grid gap-2 ${
        compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"
      }`}
    >
      {BODY_PART_CONDITION_ORDER.map((condition) => {
        const meta = getBodyPartConditionMeta(condition, language);
        return (
          <div
            key={condition}
            className="flex items-start gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-2 dark:border-[#334155] dark:bg-[#1E293B]"
          >
            <span
              className={`mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full ${meta.swatchClass}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold leading-tight text-[#0F172A] dark:text-white">
                {compact ? meta.shortLabel : meta.label}
              </p>
              {!compact && (
                <p className="mt-0.5 text-[10px] leading-snug text-[#64748B] dark:text-[#94A3B8]">
                  {meta.description}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
