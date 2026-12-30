import { scryptSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import {
  BOOST_PRICE_TRY,
  DEALER_PRO_DEFAULT_PRICE_TRY,
  INDIVIDUAL_PRO_PRICE_TRY,
  LISTING_PUBLISH_PRICE_TRY,
  BodyPartCondition as SharedBodyPartCondition,
  BodyType as SharedBodyType,
  CarBodyPartId,
  deriveLegacyDamageLists,
  resolveBrandLogoUrl,
} from "@repo/shared";
import {
  BodyType,
  DealerVerificationStatus,
  FuelType,
  LanguagePreference,
  ListingStatus,
  NotificationType,
  PaymentStatus,
  PaymentType,
  Prisma,
  PrismaClient,
  SubscriptionStatus,
  Transmission,
  UserRole,
} from "@prisma/client";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
// Support both tsx (prisma/seed.ts -> ../.env) and compiled JS (dist-seed/prisma/seed.js -> ../../.env)
const seedEnvCandidates = [
  path.resolve(currentDir, "../.env"),
  path.resolve(currentDir, "../../.env"),
];
for (const envPath of seedEnvCandidates) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

const prisma = new PrismaClient();

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function daysAgo(days: number, extraHours = 0): Date {
  return new Date(Date.now() - days * DAY_MS - extraHours * HOUR_MS);
}

function daysFromNow(days: number, extraHours = 0): Date {
  return new Date(Date.now() + days * DAY_MS + extraHours * HOUR_MS);
}

function hashPassword(password: string, salt: string): string {
  const derivedKey = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derivedKey}`;
}

// Verified Cloudinary media URLs generated from real Wikimedia Commons car photos & bespoke dealer emblems
const DEALER_LOGO_URLS = {
  "bosphorus-auto-gallery":
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549092/motorbay/showcase/dealers/bosphorus-auto-gallery.png",
  "anatolia-motors":
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549095/motorbay/showcase/dealers/anatolia-motors.png",
  "aegean-premium-auto":
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549097/motorbay/showcase/dealers/aegean-premium-auto.png",
  "marmara-oto-galeri":
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549100/motorbay/showcase/dealers/marmara-oto-galeri.png",
  "riviera-auto-trade":
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549102/motorbay/showcase/dealers/riviera-auto-trade.png",
} as const;

const CAR_IMAGE_URLS: Record<string, string[]> = {
  "2024-bmw-320i-m-sport-istanbul-besiktas": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549121/motorbay/showcase/cars/2024-bmw-320i-m-sport-istanbul-besiktas-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549120/motorbay/showcase/cars/2024-bmw-320i-m-sport-istanbul-besiktas-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549120/motorbay/showcase/cars/2024-bmw-320i-m-sport-istanbul-besiktas-2.webp",
  ],
  "2023-mercedes-benz-c-200-4matic-amg-istanbul-sariyer": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549128/motorbay/showcase/cars/2023-mercedes-benz-c-200-4matic-amg-istanbul-sariyer-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549120/motorbay/showcase/cars/2023-mercedes-benz-c-200-4matic-amg-istanbul-sariyer-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549138/motorbay/showcase/cars/2023-mercedes-benz-c-200-4matic-amg-istanbul-sariyer-2.webp",
  ],
  "2023-porsche-taycan-4s-istanbul-besiktas": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549145/motorbay/showcase/cars/2023-porsche-taycan-4s-istanbul-besiktas-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549130/motorbay/showcase/cars/2023-porsche-taycan-4s-istanbul-besiktas-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549146/motorbay/showcase/cars/2023-porsche-taycan-4s-istanbul-besiktas-2.webp",
  ],
  "2024-tesla-model-y-long-range-ankara-cankaya": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549142/motorbay/showcase/cars/2024-tesla-model-y-long-range-ankara-cankaya-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549153/motorbay/showcase/cars/2024-tesla-model-y-long-range-ankara-cankaya-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549161/motorbay/showcase/cars/2024-tesla-model-y-long-range-ankara-cankaya-2.webp",
  ],
  "2023-bmw-x3-xdrive20i-m-sport-ankara-cankaya": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549147/motorbay/showcase/cars/2023-bmw-x3-xdrive20i-m-sport-ankara-cankaya-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549163/motorbay/showcase/cars/2023-bmw-x3-xdrive20i-m-sport-ankara-cankaya-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549157/motorbay/showcase/cars/2023-bmw-x3-xdrive20i-m-sport-ankara-cankaya-2.webp",
  ],
  "2023-audi-q5-40-tdi-quattro-izmir-bayrakli": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549169/motorbay/showcase/cars/2023-audi-q5-40-tdi-quattro-izmir-bayrakli-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549178/motorbay/showcase/cars/2023-audi-q5-40-tdi-quattro-izmir-bayrakli-1.webp",
  ],
  "2023-hyundai-tucson-1-6-tgdi-elite-plus-bursa-nilufer": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549164/motorbay/showcase/cars/2023-hyundai-tucson-1-6-tgdi-elite-plus-bursa-nilufer-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549180/motorbay/showcase/cars/2023-hyundai-tucson-1-6-tgdi-elite-plus-bursa-nilufer-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549172/motorbay/showcase/cars/2023-hyundai-tucson-1-6-tgdi-elite-plus-bursa-nilufer-2.webp",
  ],
  "2023-volvo-xc60-b4-inscription-ankara-cankaya": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549187/motorbay/showcase/cars/2023-volvo-xc60-b4-inscription-ankara-cankaya-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549193/motorbay/showcase/cars/2023-volvo-xc60-b4-inscription-ankara-cankaya-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549183/motorbay/showcase/cars/2023-volvo-xc60-b4-inscription-ankara-cankaya-2.webp",
  ],
  "2023-volkswagen-tiguan-1-5-tsi-r-line-ankara-cankaya": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549200/motorbay/showcase/cars/2023-volkswagen-tiguan-1-5-tsi-r-line-ankara-cankaya-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549191/motorbay/showcase/cars/2023-volkswagen-tiguan-1-5-tsi-r-line-ankara-cankaya-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549207/motorbay/showcase/cars/2023-volkswagen-tiguan-1-5-tsi-r-line-ankara-cankaya-2.webp",
  ],
  "2022-bmw-420i-coupe-m-sport-istanbul-besiktas": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549218/motorbay/showcase/cars/2022-bmw-420i-coupe-m-sport-istanbul-besiktas-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549200/motorbay/showcase/cars/2022-bmw-420i-coupe-m-sport-istanbul-besiktas-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549218/motorbay/showcase/cars/2022-bmw-420i-coupe-m-sport-istanbul-besiktas-2.webp",
  ],
  "2021-audi-a4-avant-40-tdi-s-line-izmir-konak": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549210/motorbay/showcase/cars/2021-audi-a4-avant-40-tdi-s-line-izmir-konak-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549225/motorbay/showcase/cars/2021-audi-a4-avant-40-tdi-s-line-izmir-konak-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549237/motorbay/showcase/cars/2021-audi-a4-avant-40-tdi-s-line-izmir-konak-2.webp",
  ],
  "2022-ford-ranger-wildtrak-4x4-izmir-bayrakli": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549218/motorbay/showcase/cars/2022-ford-ranger-wildtrak-4x4-izmir-bayrakli-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549235/motorbay/showcase/cars/2022-ford-ranger-wildtrak-4x4-izmir-bayrakli-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549226/motorbay/showcase/cars/2022-ford-ranger-wildtrak-4x4-izmir-bayrakli-2.webp",
  ],
  "2021-volkswagen-passat-1-5-tsi-elegance-izmir-bornova": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549238/motorbay/showcase/cars/2021-volkswagen-passat-1-5-tsi-elegance-izmir-bornova-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549262/motorbay/showcase/cars/2021-volkswagen-passat-1-5-tsi-elegance-izmir-bornova-1.webp",
  ],
  "2022-honda-civic-1-5-vtec-eco-elegance-antalya-muratpasa": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549231/motorbay/showcase/cars/2022-honda-civic-1-5-vtec-eco-elegance-antalya-muratpasa-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549250/motorbay/showcase/cars/2022-honda-civic-1-5-vtec-eco-elegance-antalya-muratpasa-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549242/motorbay/showcase/cars/2022-honda-civic-1-5-vtec-eco-elegance-antalya-muratpasa-2.webp",
  ],
  "2022-toyota-corolla-1-8-hybrid-flame-istanbul-kadikoy": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549254/motorbay/showcase/cars/2022-toyota-corolla-1-8-hybrid-flame-istanbul-kadikoy-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549276/motorbay/showcase/cars/2022-toyota-corolla-1-8-hybrid-flame-istanbul-kadikoy-1.webp",
  ],
  "2023-volkswagen-golf-1-5-etsi-style-istanbul-kadikoy": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549242/motorbay/showcase/cars/2023-volkswagen-golf-1-5-etsi-style-istanbul-kadikoy-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549265/motorbay/showcase/cars/2023-volkswagen-golf-1-5-etsi-style-istanbul-kadikoy-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549256/motorbay/showcase/cars/2023-volkswagen-golf-1-5-etsi-style-istanbul-kadikoy-2.webp",
  ],
  "2023-renault-clio-1-0-tce-esprit-alpine-eskisehir-tepebasi": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549270/motorbay/showcase/cars/2023-renault-clio-1-0-tce-esprit-alpine-eskisehir-tepebasi-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549297/motorbay/showcase/cars/2023-renault-clio-1-0-tce-esprit-alpine-eskisehir-tepebasi-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549257/motorbay/showcase/cars/2023-renault-clio-1-0-tce-esprit-alpine-eskisehir-tepebasi-2.webp",
  ],
  "2021-mercedes-benz-e-220-d-amg-istanbul-atasehir": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549283/motorbay/showcase/cars/2021-mercedes-benz-e-220-d-amg-istanbul-atasehir-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549269/motorbay/showcase/cars/2021-mercedes-benz-e-220-d-amg-istanbul-atasehir-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549285/motorbay/showcase/cars/2021-mercedes-benz-e-220-d-amg-istanbul-atasehir-2.webp",
  ],
  "2023-bmw-520i-executive-m-sport-istanbul-besiktas": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549318/motorbay/showcase/cars/2023-bmw-520i-executive-m-sport-istanbul-besiktas-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549275/motorbay/showcase/cars/2023-bmw-520i-executive-m-sport-istanbul-besiktas-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549299/motorbay/showcase/cars/2023-bmw-520i-executive-m-sport-istanbul-besiktas-2.webp",
  ],
  "2022-toyota-c-hr-1-8-hybrid-izmir-bornova": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549293/motorbay/showcase/cars/2022-toyota-c-hr-1-8-hybrid-izmir-bornova-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549324/motorbay/showcase/cars/2022-toyota-c-hr-1-8-hybrid-izmir-bornova-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549332/motorbay/showcase/cars/2022-toyota-c-hr-1-8-hybrid-izmir-bornova-2.webp",
  ],
  "2021-renault-megane-1-5-blue-dci-bursa-nilufer": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549305/motorbay/showcase/cars/2021-renault-megane-1-5-blue-dci-bursa-nilufer-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549320/motorbay/showcase/cars/2021-renault-megane-1-5-blue-dci-bursa-nilufer-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549313/motorbay/showcase/cars/2021-renault-megane-1-5-blue-dci-bursa-nilufer-2.webp",
  ],
  "2023-honda-cr-v-2-0-ehev-izmir-bornova": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549349/motorbay/showcase/cars/2023-honda-cr-v-2-0-ehev-izmir-bornova-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549351/motorbay/showcase/cars/2023-honda-cr-v-2-0-ehev-izmir-bornova-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549325/motorbay/showcase/cars/2023-honda-cr-v-2-0-ehev-izmir-bornova-2.webp",
  ],
  "2022-mercedes-benz-glc-180-amg-ankara-cankaya": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549344/motorbay/showcase/cars/2022-mercedes-benz-glc-180-amg-ankara-cankaya-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549325/motorbay/showcase/cars/2022-mercedes-benz-glc-180-amg-ankara-cankaya-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549363/motorbay/showcase/cars/2022-mercedes-benz-glc-180-amg-ankara-cankaya-2.webp",
  ],
  "2022-audi-a3-sportback-35-tfsi-istanbul-besiktas": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549363/motorbay/showcase/cars/2022-audi-a3-sportback-35-tfsi-istanbul-besiktas-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549336/motorbay/showcase/cars/2022-audi-a3-sportback-35-tfsi-istanbul-besiktas-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549363/motorbay/showcase/cars/2022-audi-a3-sportback-35-tfsi-istanbul-besiktas-2.webp",
  ],
  "2021-volkswagen-golf-1-0-etsi-life-istanbul-kadikoy": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549341/motorbay/showcase/cars/2021-volkswagen-golf-1-0-etsi-life-istanbul-kadikoy-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549377/motorbay/showcase/cars/2021-volkswagen-golf-1-0-etsi-life-istanbul-kadikoy-1.webp",
  ],
  "2020-toyota-rav4-2-5-hybrid-izmir-bayrakli": [
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549376/motorbay/showcase/cars/2020-toyota-rav4-2-5-hybrid-izmir-bayrakli-0.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549354/motorbay/showcase/cars/2020-toyota-rav4-2-5-hybrid-izmir-bayrakli-1.webp",
    "https://res.cloudinary.com/dvmvhyi7d/image/upload/v1798549374/motorbay/showcase/cars/2020-toyota-rav4-2-5-hybrid-izmir-bayrakli-2.webp",
  ],
};

interface SeedBrandInput {
  name: string;
  slug: string;
  models: Array<{
    name: string;
    slug: string;
    trims: Array<{ name: string; slug: string }>;
  }>;
}

const BRANDS_DATA: SeedBrandInput[] = [
  {
    name: "BMW",
    slug: "bmw",
    models: [
      {
        name: "3 Series",
        slug: "3-series",
        trims: [
          { name: "320i M Sport", slug: "320i-m-sport" },
          { name: "320i First Edition", slug: "320i-first-edition" },
          { name: "320i Sport Line", slug: "320i-sport-line" },
        ],
      },
      {
        name: "4 Series",
        slug: "4-series",
        trims: [
          { name: "420i Coupe M Sport", slug: "420i-coupe-m-sport" },
          { name: "420i Gran Coupe Edition M", slug: "420i-gran-coupe-edition-m" },
        ],
      },
      {
        name: "5 Series",
        slug: "5-series",
        trims: [
          { name: "520i Executive M Sport", slug: "520i-executive-m-sport" },
          { name: "520d xDrive Luxury Line", slug: "520d-xdrive-luxury-line" },
        ],
      },
      {
        name: "X3",
        slug: "x3",
        trims: [
          { name: "xDrive20i M Sport", slug: "xdrive20i-m-sport" },
          { name: "xDrive20i xLine", slug: "xdrive20i-xline" },
        ],
      },
    ],
  },
  {
    name: "Mercedes-Benz",
    slug: "mercedes-benz",
    models: [
      {
        name: "C-Class",
        slug: "c-class",
        trims: [
          { name: "C 200 4MATIC AMG", slug: "c-200-4matic-amg" },
          { name: "C 180 Avantgarde", slug: "c-180-avantgarde" },
        ],
      },
      {
        name: "E-Class",
        slug: "e-class",
        trims: [
          { name: "E 220 d AMG", slug: "e-220-d-amg" },
          { name: "E 200 d Exclusive", slug: "e-200-d-exclusive" },
        ],
      },
      {
        name: "GLC",
        slug: "glc",
        trims: [
          { name: "GLC 180 AMG", slug: "glc-180-amg" },
          { name: "GLC 220 d 4MATIC Exclusive", slug: "glc-220-d-4matic-exclusive" },
        ],
      },
    ],
  },
  {
    name: "Volkswagen",
    slug: "volkswagen",
    models: [
      {
        name: "Golf",
        slug: "golf",
        trims: [
          { name: "1.5 eTSI Style", slug: "1-5-etsi-style" },
          { name: "1.0 eTSI Life", slug: "1-0-etsi-life" },
          { name: "1.5 eTSI R-Line", slug: "1-5-etsi-r-line" },
        ],
      },
      {
        name: "Passat",
        slug: "passat",
        trims: [
          { name: "1.5 TSI Elegance", slug: "1-5-tsi-elegance" },
          { name: "1.5 TSI Business", slug: "1-5-tsi-business" },
        ],
      },
      {
        name: "Tiguan",
        slug: "tiguan",
        trims: [
          { name: "1.5 TSI R-Line", slug: "1-5-tsi-r-line" },
          { name: "1.5 TSI Elegance", slug: "1-5-tsi-elegance" },
        ],
      },
    ],
  },
  {
    name: "Audi",
    slug: "audi",
    models: [
      {
        name: "A3",
        slug: "a3",
        trims: [
          { name: "35 TFSI S Line", slug: "35-tfsi-s-line" },
          { name: "35 TFSI Advanced", slug: "35-tfsi-advanced" },
        ],
      },
      {
        name: "A4",
        slug: "a4",
        trims: [
          { name: "40 TDI Avant S Line", slug: "40-tdi-avant-s-line" },
          { name: "45 TFSI Quattro Advanced", slug: "45-tfsi-quattro-advanced" },
        ],
      },
      {
        name: "Q5",
        slug: "q5",
        trims: [
          { name: "40 TDI Quattro S Line", slug: "40-tdi-quattro-s-line" },
          { name: "40 TDI Quattro Advanced", slug: "40-tdi-quattro-advanced" },
        ],
      },
    ],
  },
  {
    name: "Toyota",
    slug: "toyota",
    models: [
      {
        name: "Corolla",
        slug: "corolla",
        trims: [
          { name: "1.8 Hybrid Flame X-Pack", slug: "1-8-hybrid-flame-x-pack" },
          { name: "1.8 Hybrid Passion X-Pack", slug: "1-8-hybrid-passion-x-pack" },
          { name: "1.5 Vision Plus", slug: "1-5-vision-plus" },
        ],
      },
      {
        name: "C-HR",
        slug: "c-hr",
        trims: [
          { name: "1.8 Hybrid Passion X-Sport", slug: "1-8-hybrid-passion-x-sport" },
          { name: "1.8 Hybrid Flame", slug: "1-8-hybrid-flame" },
        ],
      },
      {
        name: "RAV4",
        slug: "rav4",
        trims: [
          { name: "2.5 Hybrid Flame", slug: "2-5-hybrid-flame" },
          { name: "2.5 Hybrid Passion X-Pack", slug: "2-5-hybrid-passion-x-pack" },
        ],
      },
    ],
  },
  {
    name: "Honda",
    slug: "honda",
    models: [
      {
        name: "Civic",
        slug: "civic",
        trims: [
          { name: "1.5 VTEC Eco Elegance", slug: "1-5-vtec-eco-elegance" },
          { name: "1.5 VTEC Turbo Executive+", slug: "1-5-vtec-turbo-executive-plus" },
        ],
      },
      {
        name: "CR-V",
        slug: "cr-v",
        trims: [
          { name: "2.0 e:HEV Advance", slug: "2-0-e-hev-advance" },
          { name: "1.5 VTEC Turbo Lifestyle", slug: "1-5-vtec-turbo-lifestyle" },
        ],
      },
    ],
  },
  {
    name: "Renault",
    slug: "renault",
    models: [
      {
        name: "Clio",
        slug: "clio",
        trims: [
          { name: "1.0 TCe Techno Esprit Alpine", slug: "1-0-tce-techno-esprit-alpine" },
          { name: "1.0 TCe Evolution", slug: "1-0-tce-evolution" },
        ],
      },
      {
        name: "Megane",
        slug: "megane",
        trims: [
          { name: "1.5 Blue dCi Touch", slug: "1-5-blue-dci-touch" },
          { name: "1.3 TCe Icon", slug: "1-3-tce-icon" },
        ],
      },
    ],
  },
  {
    name: "Volvo",
    slug: "volvo",
    models: [
      {
        name: "XC60",
        slug: "xc60",
        trims: [
          { name: "B4 Mild Hybrid Inscription", slug: "b4-mild-hybrid-inscription" },
          { name: "T8 Recharge Ultimate Dark", slug: "t8-recharge-ultimate-dark" },
        ],
      },
    ],
  },
  {
    name: "Tesla",
    slug: "tesla",
    models: [
      {
        name: "Model Y",
        slug: "model-y",
        trims: [
          { name: "Long Range Dual Motor", slug: "long-range-dual-motor" },
          { name: "RWD Standard Range", slug: "rwd-standard-range" },
        ],
      },
    ],
  },
  {
    name: "Porsche",
    slug: "porsche",
    models: [
      {
        name: "Taycan",
        slug: "taycan",
        trims: [
          { name: "4S Performance Plus", slug: "4s-performance-plus" },
          { name: "Turbo S", slug: "turbo-s" },
        ],
      },
    ],
  },
  {
    name: "Ford",
    slug: "ford",
    models: [
      {
        name: "Ranger",
        slug: "ranger",
        trims: [
          { name: "Wildtrak 2.0 EcoBlue 4x4", slug: "wildtrak-2-0-ecoblue-4x4" },
          { name: "XLT 2.0 EcoBlue 4x4", slug: "xlt-2-0-ecoblue-4x4" },
        ],
      },
    ],
  },
  {
    name: "Hyundai",
    slug: "hyundai",
    models: [
      {
        name: "Tucson",
        slug: "tucson",
        trims: [
          { name: "1.6 T-GDI Elite Plus 4x4", slug: "1-6-tgdi-elite-plus-4x4" },
          { name: "1.6 T-GDI Comfort", slug: "1-6-tgdi-comfort" },
        ],
      },
    ],
  },
];

interface DamagePartSeed {
  condition: SharedBodyPartCondition;
  comment?: string;
}

interface SeedListingInput {
  slug: string;
  sellerEmail: string;
  brandSlug: string;
  modelSlug: string;
  trimSlug: string;
  title: string;
  description: string;
  price: string;
  year: number;
  mileage: number;
  fuelType: FuelType;
  transmission: Transmission;
  bodyType: BodyType;
  color: string;
  city: string;
  district: string;
  features: Prisma.InputJsonObject;
  tramerRecordTry: number;
  damageSummary: string;
  damageParts?: Partial<Record<CarBodyPartId, DamagePartSeed>>;
  status: ListingStatus;
  isFeatured: boolean;
  featuredRemainingDays?: number;
  pendingFeaturedBoost?: boolean;
  createdDaysAgo: number;
  publishedDaysAgo?: number;
  expiresDaysOffset?: number;
  viewsCount: number;
}

function buildDamageReportJson(input: SeedListingInput): Prisma.InputJsonObject {
  const parts: Record<
    string,
    { condition: SharedBodyPartCondition; comment: string }
  > = {};

  for (const [partId, entry] of Object.entries(input.damageParts ?? {})) {
    if (!entry) continue;
    parts[partId] = {
      condition: entry.condition,
      comment: entry.comment ?? "",
    };
  }

  const { paintedParts, replacedParts } = deriveLegacyDamageLists(
    input.bodyType as unknown as SharedBodyType,
    parts,
  );

  return {
    tramerRecordTry: input.tramerRecordTry,
    paintedParts,
    replacedParts,
    summary: input.damageSummary,
    parts,
  };
}

const LISTINGS_DATA: SeedListingInput[] = [
  // ── PUBLISHED — FEATURED (7 boosted listings) ────────────────────────────
  {
    slug: "2024-bmw-320i-m-sport-istanbul-besiktas",
    sellerEmail: "dealer.istanbul@motorbay.com.tr",
    brandSlug: "bmw",
    modelSlug: "3-series",
    trimSlug: "320i-m-sport",
    title: "2024 BMW 320i M Sport — Borusan Delivery, Sunroof, Harman Kardon",
    description:
      "Authorized Borusan Auto delivery 2024 BMW 320i M Sport with full service history. Equipped with Laser LED headlights, Harman Kardon surround audio, electric memory seats, 360-degree camera, and Driving Assistant Professional. Accident-free, original paint throughout, factory warranty active.",
    price: "2980000.00",
    year: 2024,
    mileage: 18400,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SEDAN,
    color: "Skyscraper Grey",
    city: "İstanbul",
    district: "Beşiktaş",
    features: {
      sunroof: true,
      heatedSeats: true,
      laneAssist: true,
      adaptiveCruiseControl: true,
      harmanKardonAudio: true,
      appleCarPlay: true,
      parkingCamera360: true,
      digitalCockpit: true,
      keylessEntry: true,
    },
    tramerRecordTry: 0,
    damageSummary:
      "Accident-free, zero Tramer record, all 13 body panels verified original.",
    status: ListingStatus.PUBLISHED,
    isFeatured: true,
    featuredRemainingDays: 6.5,
    createdDaysAgo: 2,
    publishedDaysAgo: 1,
    viewsCount: 642,
  },
  {
    slug: "2023-mercedes-benz-c-200-4matic-amg-istanbul-sariyer",
    sellerEmail: "dealer.istanbul@motorbay.com.tr",
    brandSlug: "mercedes-benz",
    modelSlug: "c-class",
    trimSlug: "c-200-4matic-amg",
    title: "2023 Mercedes-Benz C 200 4MATIC AMG — Panoramic Roof, Burmester",
    description:
      "One-owner indoor-garage 2023 Mercedes-Benz C 200 4MATIC AMG Line. Features Burmester 3D sound system, panoramic glass sunroof, 64-color ambient lighting, blind spot monitoring, and full leather cabin. Independent inspection report available at our Beşiktaş showroom.",
    price: "3490000.00",
    year: 2023,
    mileage: 24200,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SEDAN,
    color: "Obsidian Black",
    city: "İstanbul",
    district: "Sarıyer",
    features: {
      sunroof: true,
      panoramicRoof: true,
      heatedSeats: true,
      laneAssist: true,
      blindSpotMonitor: true,
      burmesterAudio: true,
      appleCarPlay: true,
      leatherInterior: true,
      memorySeats: true,
    },
    tramerRecordTry: 0,
    damageSummary:
      "Original factory paint on every panel. No replaced parts or Tramer history.",
    status: ListingStatus.PUBLISHED,
    isFeatured: true,
    featuredRemainingDays: 5.8,
    createdDaysAgo: 3,
    publishedDaysAgo: 2,
    viewsCount: 589,
  },
  {
    slug: "2023-porsche-taycan-4s-istanbul-besiktas",
    sellerEmail: "dealer.istanbul@motorbay.com.tr",
    brandSlug: "porsche",
    modelSlug: "taycan",
    trimSlug: "4s-performance-plus",
    title: "2023 Porsche Taycan 4S Performance Plus — Electric AWD, Air Suspension",
    description:
      "Doğuş Auto delivered 2023 Porsche Taycan 4S with Performance Battery Plus (93.4 kWh). Includes Sport Chrono package, adaptive air suspension, panoramic fixed glass roof, head-up display, and 360° surround view. Battery health certified at 98%.",
    price: "6450000.00",
    year: 2023,
    mileage: 14600,
    fuelType: FuelType.ELECTRIC,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.COUPE,
    color: "Volcano Grey",
    city: "İstanbul",
    district: "Beşiktaş",
    features: {
      panoramicRoof: true,
      heatedSeats: true,
      heatedSteeringWheel: true,
      headUpDisplay: true,
      laneAssist: true,
      adaptiveCruiseControl: true,
      parkingCamera360: true,
      leatherInterior: true,
      digitalCockpit: true,
      keylessEntry: true,
    },
    tramerRecordTry: 0,
    damageSummary:
      "Showroom condition EV coupe. Original paint, PPF protected front end.",
    status: ListingStatus.PUBLISHED,
    isFeatured: true,
    featuredRemainingDays: 6.9,
    createdDaysAgo: 1,
    publishedDaysAgo: 1,
    viewsCount: 681,
  },
  {
    slug: "2024-tesla-model-y-long-range-ankara-cankaya",
    sellerEmail: "dealer.ankara@motorbay.com.tr",
    brandSlug: "tesla",
    modelSlug: "model-y",
    trimSlug: "long-range-dual-motor",
    title: "2024 Tesla Model Y Long Range Dual Motor — Autopilot, Heat Pump",
    description:
      "Low-mileage 2024 Tesla Model Y Long Range AWD in Midnight Silver. Full glass roof, heated front and rear seats, heated steering wheel, wireless phone chargers, power tailgate, and over-the-air software updates. Includes home wall-connector cable.",
    price: "2390000.00",
    year: 2024,
    mileage: 11200,
    fuelType: FuelType.ELECTRIC,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SUV,
    color: "Midnight Silver",
    city: "Ankara",
    district: "Çankaya",
    features: {
      panoramicRoof: true,
      heatedSeats: true,
      heatedSteeringWheel: true,
      laneAssist: true,
      adaptiveCruiseControl: true,
      blindSpotMonitor: true,
      parkingCamera360: true,
      powerTailgate: true,
      wirelessCharging: true,
      keylessEntry: true,
    },
    tramerRecordTry: 0,
    damageSummary: "No paint, no replaced parts, zero Tramer record.",
    status: ListingStatus.PUBLISHED,
    isFeatured: true,
    featuredRemainingDays: 5.2,
    createdDaysAgo: 3,
    publishedDaysAgo: 2,
    viewsCount: 514,
  },
  {
    slug: "2023-bmw-x3-xdrive20i-m-sport-ankara-cankaya",
    sellerEmail: "dealer.ankara@motorbay.com.tr",
    brandSlug: "bmw",
    modelSlug: "x3",
    trimSlug: "xdrive20i-m-sport",
    title: "2023 BMW X3 xDrive20i M Sport — Phytonic Blue, Head-Up, 360° Cam",
    description:
      "Well-optioned 2023 BMW X3 xDrive20i M Sport maintained solely at BMW authorized centers. Features head-up display, panoramic glass roof, adaptive suspension, power tailgate, and 3-zone climate control. Ready for immediate test drive in Çankaya.",
    price: "3920000.00",
    year: 2023,
    mileage: 21800,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SUV,
    color: "Phytonic Blue",
    city: "Ankara",
    district: "Çankaya",
    features: {
      sunroof: true,
      panoramicRoof: true,
      heatedSeats: true,
      headUpDisplay: true,
      laneAssist: true,
      adaptiveCruiseControl: true,
      parkingCamera360: true,
      powerTailgate: true,
      threeZoneClimate: true,
    },
    tramerRecordTry: 0,
    damageSummary: "Original factory finish, clean history, zero Tramer.",
    status: ListingStatus.PUBLISHED,
    isFeatured: true,
    featuredRemainingDays: 4.4,
    createdDaysAgo: 4,
    publishedDaysAgo: 3,
    viewsCount: 398,
  },
  {
    slug: "2023-audi-q5-40-tdi-quattro-izmir-bayrakli",
    sellerEmail: "dealer.izmir@motorbay.com.tr",
    brandSlug: "audi",
    modelSlug: "q5",
    trimSlug: "40-tdi-quattro-s-line",
    title: "2023 Audi Q5 40 TDI Quattro S Line — Matrix LED, Virtual Cockpit",
    description:
      "Clean executive diesel SUV with Quattro AWD and S-Tronic transmission. Matrix LED headlights, Virtual Cockpit Plus, heated leather sport seats, and wireless CarPlay. Only plastic front bumper repainted due to a light curb scrape — full invoice included.",
    price: "3750000.00",
    year: 2023,
    mileage: 29500,
    fuelType: FuelType.DIESEL,
    transmission: Transmission.SEMI_AUTOMATIC,
    bodyType: BodyType.SUV,
    color: "Glacier White",
    city: "İzmir",
    district: "Bayraklı",
    features: {
      sunroof: true,
      heatedSeats: true,
      matrixLedHeadlights: true,
      digitalCockpit: true,
      laneAssist: true,
      appleCarPlay: true,
      powerTailgate: true,
      leatherInterior: true,
    },
    tramerRecordTry: 12000,
    damageSummary:
      "All metal panels are original. Front bumper cosmetically repainted after minor parking scuff.",
    damageParts: {
      [CarBodyPartId.FRONT_BUMPER]: {
        condition: SharedBodyPartCondition.PAINTED,
        comment: "Cosmetic respray at authorized body shop; invoice verified.",
      },
    },
    status: ListingStatus.PUBLISHED,
    isFeatured: true,
    featuredRemainingDays: 3.7,
    createdDaysAgo: 5,
    publishedDaysAgo: 4,
    viewsCount: 362,
  },
  {
    slug: "2023-hyundai-tucson-1-6-tgdi-elite-plus-bursa-nilufer",
    sellerEmail: "mert.aydin@example.com",
    brandSlug: "hyundai",
    modelSlug: "tucson",
    trimSlug: "1-6-tgdi-elite-plus-4x4",
    title: "2023 Hyundai Tucson 1.6 T-GDI Elite Plus 4x4 — Panoramic Roof",
    description:
      "Private seller Individual Pro listing. Full-package 2023 Hyundai Tucson Elite Plus AWD with panoramic sunroof, ventilated & heated leather seats, blind-spot view monitor, 360° camera, and factory warranty remaining. Strictly non-smoker cabin.",
    price: "2080000.00",
    year: 2023,
    mileage: 28100,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.SEMI_AUTOMATIC,
    bodyType: BodyType.SUV,
    color: "Atlas White",
    city: "Bursa",
    district: "Nilüfer",
    features: {
      panoramicRoof: true,
      heatedSeats: true,
      heatedSteeringWheel: true,
      blindSpotMonitor: true,
      laneAssist: true,
      parkingCamera360: true,
      powerTailgate: true,
      wirelessCharging: true,
      appleCarPlay: true,
    },
    tramerRecordTry: 0,
    damageSummary:
      "Completely original and accident-free. Zero Tramer record.",
    status: ListingStatus.PUBLISHED,
    isFeatured: true,
    featuredRemainingDays: 4.9,
    createdDaysAgo: 4,
    publishedDaysAgo: 3,
    viewsCount: 427,
  },

  // ── PUBLISHED — STANDARD (11 listings) ───────────────────────────────────
  {
    slug: "2023-volvo-xc60-b4-inscription-ankara-cankaya",
    sellerEmail: "dealer.ankara@motorbay.com.tr",
    brandSlug: "volvo",
    modelSlug: "xc60",
    trimSlug: "b4-mild-hybrid-inscription",
    title: "2023 Volvo XC60 B4 Mild Hybrid Inscription — Crystal White, Pilot Assist",
    description:
      "Scandinavian luxury family SUV featuring Pilot Assist semi-autonomous driving, panoramic sunroof, Harman Kardon audio, Orrefors crystal shifter, and heated Nappa leather seats. Complete Volvo authorized dealer maintenance records included.",
    price: "3640000.00",
    year: 2023,
    mileage: 26300,
    fuelType: FuelType.HYBRID,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SUV,
    color: "Crystal White",
    city: "Ankara",
    district: "Çankaya",
    features: {
      panoramicRoof: true,
      heatedSeats: true,
      heatedSteeringWheel: true,
      adaptiveCruiseControl: true,
      laneAssist: true,
      blindSpotMonitor: true,
      harmanKardonAudio: true,
      leatherInterior: true,
      powerTailgate: true,
      memorySeats: true,
    },
    tramerRecordTry: 0,
    damageSummary: "No paint, no damage, full authorized Volvo inspection.",
    status: ListingStatus.PUBLISHED,
    isFeatured: false,
    createdDaysAgo: 5,
    publishedDaysAgo: 4,
    viewsCount: 289,
  },
  {
    slug: "2023-volkswagen-tiguan-1-5-tsi-r-line-ankara-cankaya",
    sellerEmail: "dealer.ankara@motorbay.com.tr",
    brandSlug: "volkswagen",
    modelSlug: "tiguan",
    trimSlug: "1-5-tsi-r-line",
    title: "2023 Volkswagen Tiguan 1.5 TSI R-Line — IQ.Light, Digital Cockpit",
    description:
      "Doğuş Auto sourced 2023 Volkswagen Tiguan R-Line in Ruby Red Metallic. Matrix IQ.Light LED headlights, panoramic sunroof, heated steering wheel, 3-zone climate control, and wireless App-Connect. Freshly serviced.",
    price: "2290000.00",
    year: 2023,
    mileage: 22700,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.SEMI_AUTOMATIC,
    bodyType: BodyType.SUV,
    color: "Ruby Red",
    city: "Ankara",
    district: "Çankaya",
    features: {
      sunroof: true,
      panoramicRoof: true,
      heatedSeats: true,
      heatedSteeringWheel: true,
      matrixLedHeadlights: true,
      digitalCockpit: true,
      threeZoneClimate: true,
      powerTailgate: true,
      appleCarPlay: true,
    },
    tramerRecordTry: 0,
    damageSummary: "Accident-free, zero Tramer, all panels original.",
    status: ListingStatus.PUBLISHED,
    isFeatured: false,
    createdDaysAgo: 6,
    publishedDaysAgo: 5,
    viewsCount: 312,
  },
  {
    slug: "2022-bmw-420i-coupe-m-sport-istanbul-besiktas",
    sellerEmail: "dealer.istanbul@motorbay.com.tr",
    brandSlug: "bmw",
    modelSlug: "4-series",
    trimSlug: "420i-coupe-m-sport",
    title: "2022 BMW 420i Coupe M Sport — Mineral White, Alcantara/Leather",
    description:
      "Head-turning two-door 2022 BMW 420i Coupe M Sport with Live Cockpit Professional, sport seats, Harman Kardon audio, sunroof, and parking assistant. Minor local touch-up on the front right fender only.",
    price: "3420000.00",
    year: 2022,
    mileage: 33100,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.COUPE,
    color: "Mineral White",
    city: "İstanbul",
    district: "Beşiktaş",
    features: {
      sunroof: true,
      heatedSeats: true,
      harmanKardonAudio: true,
      digitalCockpit: true,
      rearCamera: true,
      appleCarPlay: true,
      keylessEntry: true,
      cruiseControl: true,
    },
    tramerRecordTry: 16500,
    damageSummary:
      "No replaced panels. Local cosmetic paint on front right fender only.",
    damageParts: {
      [CarBodyPartId.FRONT_RIGHT_FENDER]: {
        condition: SharedBodyPartCondition.LOCALLY_PAINTED,
        comment: "Shallow scratch repaired locally above wheel arch.",
      },
    },
    status: ListingStatus.PUBLISHED,
    isFeatured: false,
    createdDaysAgo: 6,
    publishedDaysAgo: 5,
    viewsCount: 344,
  },
  {
    slug: "2021-audi-a4-avant-40-tdi-s-line-izmir-konak",
    sellerEmail: "dealer.izmir@motorbay.com.tr",
    brandSlug: "audi",
    modelSlug: "a4",
    trimSlug: "40-tdi-avant-s-line",
    title: "2021 Audi A4 Avant 40 TDI S Line — Touring Wagon, Full History",
    description:
      "Spacious European touring station wagon powered by Audi's efficient 2.0 TDI engine. Transparently documented front-left corner repair (fender replaced, door painted, hood locally painted at authorized Audi center) with full photos and receipts.",
    price: "2480000.00",
    year: 2021,
    mileage: 68400,
    fuelType: FuelType.DIESEL,
    transmission: Transmission.SEMI_AUTOMATIC,
    bodyType: BodyType.STATION_WAGON,
    color: "Manhattan Grey",
    city: "İzmir",
    district: "Konak",
    features: {
      heatedSeats: true,
      digitalCockpit: true,
      laneAssist: true,
      adaptiveCruiseControl: true,
      rearCamera: true,
      powerTailgate: true,
      appleCarPlay: true,
      threeZoneClimate: true,
    },
    tramerRecordTry: 42000,
    damageSummary:
      "Authorized center repair documented: front left fender replaced, front left door painted, hood locally painted.",
    damageParts: {
      [CarBodyPartId.FRONT_LEFT_FENDER]: {
        condition: SharedBodyPartCondition.REPLACED,
        comment: "OEM bolted fender replaced after low-speed junction bump.",
      },
      [CarBodyPartId.FRONT_LEFT_DOOR]: {
        condition: SharedBodyPartCondition.PAINTED,
        comment: "Color-blended paint to match new fender.",
      },
      [CarBodyPartId.HOOD]: {
        condition: SharedBodyPartCondition.LOCALLY_PAINTED,
        comment: "Front edge stone-chip blend.",
      },
    },
    status: ListingStatus.PUBLISHED,
    isFeatured: false,
    createdDaysAgo: 7,
    publishedDaysAgo: 6,
    viewsCount: 276,
  },
  {
    slug: "2022-ford-ranger-wildtrak-4x4-izmir-bayrakli",
    sellerEmail: "dealer.izmir@motorbay.com.tr",
    brandSlug: "ford",
    modelSlug: "ranger",
    trimSlug: "wildtrak-2-0-ecoblue-4x4",
    title: "2022 Ford Ranger Wildtrak 2.0 EcoBlue 4x4 — Roll Shutter, Tow Bar",
    description:
      "Heavy-duty yet refined 2022 Ford Ranger Wildtrak double-cab pickup. Features lockable aluminum cargo bed shutter, factory tow bar, heated Wildtrak leather seats, adaptive cruise control, and 4x4 low-range transfer case.",
    price: "2150000.00",
    year: 2022,
    mileage: 47900,
    fuelType: FuelType.DIESEL,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.PICKUP,
    color: "Lightning Blue",
    city: "İzmir",
    district: "Bayraklı",
    features: {
      heatedSeats: true,
      adaptiveCruiseControl: true,
      laneAssist: true,
      rearCamera: true,
      rearParkingSensors: true,
      leatherInterior: true,
      appleCarPlay: true,
      keylessEntry: true,
    },
    tramerRecordTry: 19500,
    damageSummary:
      "Light rear loading dock contact repaired: tailgate fixed (PDR), rear bumper painted, left bed side locally painted.",
    damageParts: {
      [CarBodyPartId.TAILGATE]: {
        condition: SharedBodyPartCondition.FIXED,
        comment: "Paintless dent repair on lower tailgate edge.",
      },
      [CarBodyPartId.REAR_BUMPER]: {
        condition: SharedBodyPartCondition.PAINTED,
        comment: "Rear step bumper refinished.",
      },
      [CarBodyPartId.REAR_LEFT_FENDER]: {
        condition: SharedBodyPartCondition.LOCALLY_PAINTED,
        comment: "Minor brush mark touch-up on left bed side.",
      },
    },
    status: ListingStatus.PUBLISHED,
    isFeatured: false,
    createdDaysAgo: 7,
    publishedDaysAgo: 6,
    viewsCount: 253,
  },
  {
    slug: "2021-volkswagen-passat-1-5-tsi-elegance-izmir-bornova",
    sellerEmail: "ahmet.yilmaz@example.com",
    brandSlug: "volkswagen",
    modelSlug: "passat",
    trimSlug: "1-5-tsi-elegance",
    title: "2021 Volkswagen Passat 1.5 TSI Elegance — First Owner, Service Records",
    description:
      "Family sedan from its first private owner with complete authorized VW maintenance stamps. Alcantara-leather heated seats, rear-view camera, 3-zone automatic climate control, and wireless CarPlay. Honest Tramer disclosure with detailed panel map.",
    price: "1790000.00",
    year: 2021,
    mileage: 61500,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.SEMI_AUTOMATIC,
    bodyType: BodyType.SEDAN,
    color: "Deep Black Pearl",
    city: "İzmir",
    district: "Bornova",
    features: {
      heatedSeats: true,
      laneAssist: true,
      rearCamera: true,
      rearParkingSensors: true,
      appleCarPlay: true,
      threeZoneClimate: true,
      cruiseControl: true,
    },
    tramerRecordTry: 24500,
    damageSummary:
      "Zero replaced structural panels. Right rear quarter locally painted, right rear door PDR fixed, front bumper painted.",
    damageParts: {
      [CarBodyPartId.REAR_RIGHT_FENDER]: {
        condition: SharedBodyPartCondition.LOCALLY_PAINTED,
        comment: "Light garage pillar scrape blended cleanly.",
      },
      [CarBodyPartId.REAR_RIGHT_DOOR]: {
        condition: SharedBodyPartCondition.FIXED,
        comment: "Small shopping-cart ding removed via PDR.",
      },
      [CarBodyPartId.FRONT_BUMPER]: {
        condition: SharedBodyPartCondition.PAINTED,
        comment: "Repainted to clear curb rash on lower lip.",
      },
    },
    status: ListingStatus.PUBLISHED,
    isFeatured: false,
    createdDaysAgo: 8,
    publishedDaysAgo: 7,
    viewsCount: 238,
  },
  {
    slug: "2022-honda-civic-1-5-vtec-eco-elegance-antalya-muratpasa",
    sellerEmail: "ahmet.yilmaz@example.com",
    brandSlug: "honda",
    modelSlug: "civic",
    trimSlug: "1-5-vtec-eco-elegance",
    title: "2022 Honda Civic 1.5 VTEC Eco Elegance — Factory LPG, Honda Sensing",
    description:
      "Highly economical factory-installed LPG Honda Civic Elegance. Equipped with Honda Sensing adaptive cruise control, lane keep assist, heated front seats, sunroof, LED headlights, and rear camera. Mostly highway mileage.",
    price: "1520000.00",
    year: 2022,
    mileage: 49200,
    fuelType: FuelType.LPG,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SEDAN,
    color: "Platinum White",
    city: "Antalya",
    district: "Muratpaşa",
    features: {
      sunroof: true,
      heatedSeats: true,
      laneAssist: true,
      adaptiveCruiseControl: true,
      rearCamera: true,
      appleCarPlay: true,
      startStop: true,
    },
    tramerRecordTry: 9200,
    damageSummary: "No metal panel paint or replacement. Front bumper repainted.",
    damageParts: {
      [CarBodyPartId.FRONT_BUMPER]: {
        condition: SharedBodyPartCondition.PAINTED,
        comment: "Parking scuff repaint on plastic front bumper.",
      },
    },
    status: ListingStatus.PUBLISHED,
    isFeatured: false,
    createdDaysAgo: 8,
    publishedDaysAgo: 7,
    viewsCount: 291,
  },
  {
    slug: "2022-toyota-corolla-1-8-hybrid-flame-istanbul-kadikoy",
    sellerEmail: "zeynep.kaya@example.com",
    brandSlug: "toyota",
    modelSlug: "corolla",
    trimSlug: "1-8-hybrid-flame-x-pack",
    title: "2022 Toyota Corolla 1.8 Hybrid Flame X-Pack — 4.2 L/100km, Sunroof",
    description:
      "Carefully driven city hybrid averaging 4.2 L/100km in Istanbul traffic. Covered under Toyota Guarantee ON extended warranty. Features sunroof, Toyota Safety Sense, adaptive cruise, wireless phone charging, and rear camera.",
    price: "1485000.00",
    year: 2022,
    mileage: 39800,
    fuelType: FuelType.HYBRID,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SEDAN,
    color: "Celestite Grey",
    city: "İstanbul",
    district: "Kadıköy",
    features: {
      sunroof: true,
      laneAssist: true,
      adaptiveCruiseControl: true,
      wirelessCharging: true,
      rearCamera: true,
      appleCarPlay: true,
      startStop: true,
    },
    tramerRecordTry: 0,
    damageSummary: "Completely original, zero Tramer, non-smoker vehicle.",
    status: ListingStatus.PUBLISHED,
    isFeatured: false,
    createdDaysAgo: 9,
    publishedDaysAgo: 8,
    viewsCount: 334,
  },
  {
    slug: "2023-volkswagen-golf-1-5-etsi-style-istanbul-kadikoy",
    sellerEmail: "mert.aydin@example.com",
    brandSlug: "volkswagen",
    modelSlug: "golf",
    trimSlug: "1-5-etsi-style",
    title: "2023 Volkswagen Golf 1.5 eTSI Style — Mild Hybrid DSG, Digital Cockpit",
    description:
      "Immaculate Mk8 Golf 1.5 eTSI Style with 48V mild-hybrid assistance and 7-speed DSG gearbox. Features IQ.LED lights, Digital Cockpit Pro, ambient interior lighting, lane assist, and wireless CarPlay. Fresh Michelin tires.",
    price: "1695000.00",
    year: 2023,
    mileage: 23400,
    fuelType: FuelType.HYBRID,
    transmission: Transmission.SEMI_AUTOMATIC,
    bodyType: BodyType.HATCHBACK,
    color: "Reflex Silver",
    city: "İstanbul",
    district: "Kadıköy",
    features: {
      laneAssist: true,
      adaptiveCruiseControl: true,
      digitalCockpit: true,
      appleCarPlay: true,
      wirelessCharging: true,
      rearCamera: true,
      keylessEntry: true,
    },
    tramerRecordTry: 0,
    damageSummary: "Zero Tramer record, showroom condition inside and out.",
    status: ListingStatus.PUBLISHED,
    isFeatured: false,
    createdDaysAgo: 9,
    publishedDaysAgo: 8,
    viewsCount: 218,
  },
  {
    slug: "2023-renault-clio-1-0-tce-esprit-alpine-eskisehir-tepebasi",
    sellerEmail: "zeynep.kaya@example.com",
    brandSlug: "renault",
    modelSlug: "clio",
    trimSlug: "1-0-tce-techno-esprit-alpine",
    title: "2023 Renault Clio 1.0 TCe Techno — Manual, Low KM, Ideal First Car",
    description:
      "Zippy and ultra-affordable urban hatchback with full dealership service records. Features 9.3-inch portrait multimedia screen, wireless Apple CarPlay, digital cluster, rear parking sensors, and hill-start assist.",
    price: "995000.00",
    year: 2023,
    mileage: 19600,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.MANUAL,
    bodyType: BodyType.HATCHBACK,
    color: "Iron Blue",
    city: "Eskişehir",
    district: "Tepebaşı",
    features: {
      laneAssist: true,
      rearCamera: true,
      rearParkingSensors: true,
      appleCarPlay: true,
      digitalCockpit: true,
      bluetooth: true,
      cruiseControl: true,
      startStop: true,
    },
    tramerRecordTry: 0,
    damageSummary: "Original paint everywhere, zero Tramer record.",
    status: ListingStatus.PUBLISHED,
    isFeatured: false,
    createdDaysAgo: 10,
    publishedDaysAgo: 9,
    viewsCount: 194,
  },
  {
    slug: "2021-mercedes-benz-e-220-d-amg-istanbul-atasehir",
    sellerEmail: "mert.aydin@example.com",
    brandSlug: "mercedes-benz",
    modelSlug: "e-class",
    trimSlug: "e-220-d-amg",
    title: "2021 Mercedes-Benz E 220 d AMG — Facelift W213, Soft-Close Doors",
    description:
      "Executive long-distance cruiser with facelift W213 styling, soft-close doors, dual 12.3-inch widescreen cockpit, heated memory seats, and Burmester audio. Right-side doors repainted after a light barrier brush; no structural damage.",
    price: "3350000.00",
    year: 2021,
    mileage: 74200,
    fuelType: FuelType.DIESEL,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SEDAN,
    color: "Obsidian Black",
    city: "İstanbul",
    district: "Ataşehir",
    features: {
      sunroof: true,
      heatedSeats: true,
      softCloseDoors: true,
      memorySeats: true,
      burmesterAudio: true,
      parkingCamera360: true,
      leatherInterior: true,
      digitalCockpit: true,
      laneAssist: true,
    },
    tramerRecordTry: 31800,
    damageSummary:
      "No replaced parts or chassis damage. Right-side doors repainted following a shallow side scrape.",
    damageParts: {
      [CarBodyPartId.FRONT_RIGHT_DOOR]: {
        condition: SharedBodyPartCondition.PAINTED,
        comment: "Repainted at Mercedes authorized body shop.",
      },
      [CarBodyPartId.REAR_RIGHT_DOOR]: {
        condition: SharedBodyPartCondition.LOCALLY_PAINTED,
        comment: "Color-matched local blend into rear right door.",
      },
    },
    status: ListingStatus.PUBLISHED,
    isFeatured: false,
    createdDaysAgo: 10,
    publishedDaysAgo: 9,
    viewsCount: 356,
  },

  // ── PENDING REVIEW (3 listings — Admin Moderation Queue) ─────────────────
  {
    slug: "2023-bmw-520i-executive-m-sport-istanbul-besiktas",
    sellerEmail: "dealer.istanbul@motorbay.com.tr",
    brandSlug: "bmw",
    modelSlug: "5-series",
    trimSlug: "520i-executive-m-sport",
    title: "2023 BMW 520i Executive M Sport — Soft-Close, Head-Up, Pre-Boosted",
    description:
      "Executive-spec 2023 BMW 520i M Sport awaiting final moderation approval. Submitted with Publish + 7-Day Boost bundle so it promotes automatically to the top featured tier once approved by an admin.",
    price: "4150000.00",
    year: 2023,
    mileage: 19200,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SEDAN,
    color: "Alpine White",
    city: "İstanbul",
    district: "Beşiktaş",
    features: {
      sunroof: true,
      softCloseDoors: true,
      headUpDisplay: true,
      heatedSeats: true,
      memorySeats: true,
      harmanKardonAudio: true,
      parkingCamera360: true,
      adaptiveCruiseControl: true,
      keylessEntry: true,
    },
    tramerRecordTry: 0,
    damageSummary: "Verified clean by Borusan Auto prior to trade-in.",
    status: ListingStatus.PENDING,
    isFeatured: false,
    pendingFeaturedBoost: true,
    createdDaysAgo: 0,
    viewsCount: 0,
  },
  {
    slug: "2022-toyota-c-hr-1-8-hybrid-izmir-bornova",
    sellerEmail: "ahmet.yilmaz@example.com",
    brandSlug: "toyota",
    modelSlug: "c-hr",
    trimSlug: "1-8-hybrid-passion-x-sport",
    title: "2022 Toyota C-HR 1.8 Hybrid Passion X-Sport — Bi-Tone Blue",
    description:
      "Stylish crossover hybrid with contrast black roof, JBL sound, heated front seats, and Toyota Safety Sense. Recently uploaded by Ahmet Yılmaz and waiting for admin review — ideal for demonstrating live SSE approval notifications.",
    price: "1420000.00",
    year: 2022,
    mileage: 34500,
    fuelType: FuelType.HYBRID,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SUV,
    color: "Oxide Blue / Black",
    city: "İzmir",
    district: "Bornova",
    features: {
      heatedSeats: true,
      laneAssist: true,
      adaptiveCruiseControl: true,
      blindSpotMonitor: true,
      rearCamera: true,
      appleCarPlay: true,
      keylessEntry: true,
    },
    tramerRecordTry: 0,
    damageSummary: "Accident-free, zero Tramer, original factory paint.",
    status: ListingStatus.PENDING,
    isFeatured: false,
    createdDaysAgo: 1,
    viewsCount: 0,
  },
  {
    slug: "2021-renault-megane-1-5-blue-dci-bursa-nilufer",
    sellerEmail: "dealer.bursa@motorbay.com.tr",
    brandSlug: "renault",
    modelSlug: "megane",
    trimSlug: "1-5-blue-dci-touch",
    title: "2021 Renault Megane 1.5 Blue dCi Touch — High Tramer Notice",
    description:
      "Economical fleet-maintained diesel sedan submitted by Marmara Oto Galeri (pending verification). Carries a 58,000 TRY front-end Tramer repair; useful for demonstrating admin inspection and rejection feedback presets.",
    price: "935000.00",
    year: 2021,
    mileage: 98400,
    fuelType: FuelType.DIESEL,
    transmission: Transmission.MANUAL,
    bodyType: BodyType.SEDAN,
    color: "Slate Grey",
    city: "Bursa",
    district: "Nilüfer",
    features: {
      cruiseControl: true,
      rearParkingSensors: true,
      bluetooth: true,
      startStop: true,
    },
    tramerRecordTry: 58000,
    damageSummary:
      "Front-end collision repair completed in 2023. Hood and bumper replaced, right front fender painted.",
    damageParts: {
      [CarBodyPartId.HOOD]: {
        condition: SharedBodyPartCondition.REPLACED,
        comment: "Replaced with OEM aluminum hood.",
      },
      [CarBodyPartId.FRONT_BUMPER]: {
        condition: SharedBodyPartCondition.REPLACED,
        comment: "Replaced front bumper assembly and grille.",
      },
      [CarBodyPartId.FRONT_RIGHT_FENDER]: {
        condition: SharedBodyPartCondition.PAINTED,
        comment: "Repainted right fender.",
      },
    },
    status: ListingStatus.PENDING,
    isFeatured: false,
    createdDaysAgo: 1,
    viewsCount: 0,
  },

  // ── DRAFT (2 listings — Seller Dashboard Editing & Submit) ───────────────
  {
    slug: "2023-honda-cr-v-2-0-ehev-izmir-bornova",
    sellerEmail: "ahmet.yilmaz@example.com",
    brandSlug: "honda",
    modelSlug: "cr-v",
    trimSlug: "2-0-e-hev-advance",
    title: "2023 Honda CR-V 2.0 e:HEV Advance — Draft Listing Ready to Submit",
    description:
      "Almost-complete draft listing for a spacious hybrid family SUV with panoramic roof, leather cabin, power tailgate, and Bose audio. Ready for Ahmet to edit details or submit for review during the showcase recording.",
    price: "2690000.00",
    year: 2023,
    mileage: 16500,
    fuelType: FuelType.HYBRID,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SUV,
    color: "Lunar Silver",
    city: "İzmir",
    district: "Bornova",
    features: {
      panoramicRoof: true,
      heatedSeats: true,
      heatedSteeringWheel: true,
      laneAssist: true,
      adaptiveCruiseControl: true,
      powerTailgate: true,
      leatherInterior: true,
      parkingCamera360: true,
    },
    tramerRecordTry: 0,
    damageSummary: "No paint, no replaced parts, zero Tramer.",
    status: ListingStatus.DRAFT,
    isFeatured: false,
    createdDaysAgo: 2,
    viewsCount: 0,
  },
  {
    slug: "2022-mercedes-benz-glc-180-amg-ankara-cankaya",
    sellerEmail: "dealer.ankara@motorbay.com.tr",
    brandSlug: "mercedes-benz",
    modelSlug: "glc",
    trimSlug: "glc-180-amg",
    title: "2022 Mercedes-Benz GLC 180 AMG — Polar White, Intake Inspection Draft",
    description:
      "Showroom intake draft prepared by Anatolia Motors while final detailing finishes. Panoramic glass roof, ambient lighting, 360° camera, and electric tailgate.",
    price: "3890000.00",
    year: 2022,
    mileage: 31000,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SUV,
    color: "Polar White",
    city: "Ankara",
    district: "Çankaya",
    features: {
      panoramicRoof: true,
      heatedSeats: true,
      parkingCamera360: true,
      powerTailgate: true,
      leatherInterior: true,
      laneAssist: true,
      blindSpotMonitor: true,
      appleCarPlay: true,
    },
    tramerRecordTry: 0,
    damageSummary: "Full expertise report pending final upload.",
    status: ListingStatus.DRAFT,
    isFeatured: false,
    createdDaysAgo: 2,
    viewsCount: 0,
  },

  // ── SOLD (2 listings — Completed Sales History) ──────────────────────────
  {
    slug: "2022-audi-a3-sportback-35-tfsi-istanbul-besiktas",
    sellerEmail: "dealer.istanbul@motorbay.com.tr",
    brandSlug: "audi",
    modelSlug: "a3",
    trimSlug: "35-tfsi-s-line",
    title: "2022 Audi A3 Sportback 35 TFSI S Line — Daytona Grey (SOLD)",
    description:
      "Previously listed and sold via Bosphorus Auto Gallery. S Line interior/exterior pack, Virtual Cockpit, Matrix LED lamps, and rear camera.",
    price: "1960000.00",
    year: 2022,
    mileage: 36200,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.SEMI_AUTOMATIC,
    bodyType: BodyType.HATCHBACK,
    color: "Daytona Grey",
    city: "İstanbul",
    district: "Beşiktaş",
    features: {
      digitalCockpit: true,
      matrixLedHeadlights: true,
      heatedSeats: true,
      rearCamera: true,
      appleCarPlay: true,
      cruiseControl: true,
    },
    tramerRecordTry: 0,
    damageSummary: "Sold with zero Tramer and clean 13-panel inspection.",
    status: ListingStatus.SOLD,
    isFeatured: false,
    createdDaysAgo: 16,
    publishedDaysAgo: 15,
    viewsCount: 412,
  },
  {
    slug: "2021-volkswagen-golf-1-0-etsi-life-istanbul-kadikoy",
    sellerEmail: "mert.aydin@example.com",
    brandSlug: "volkswagen",
    modelSlug: "golf",
    trimSlug: "1-0-etsi-life",
    title: "2021 Volkswagen Golf 1.0 eTSI Life — Moonstone Grey (SOLD)",
    description:
      "Sold within 9 days through MotorBay by Individual Pro seller Mert Aydın. Light rear bumper repaint disclosed transparently.",
    price: "1340000.00",
    year: 2021,
    mileage: 52000,
    fuelType: FuelType.GASOLINE,
    transmission: Transmission.SEMI_AUTOMATIC,
    bodyType: BodyType.HATCHBACK,
    color: "Moonstone Grey",
    city: "İstanbul",
    district: "Kadıköy",
    features: {
      digitalCockpit: true,
      laneAssist: true,
      appleCarPlay: true,
      rearParkingSensors: true,
      wirelessCharging: true,
      startStop: true,
    },
    tramerRecordTry: 11500,
    damageSummary: "All metal panels original; rear bumper repainted.",
    damageParts: {
      [CarBodyPartId.REAR_BUMPER]: {
        condition: SharedBodyPartCondition.PAINTED,
        comment: "Plastic bumper resprayed after reverse tap.",
      },
    },
    status: ListingStatus.SOLD,
    isFeatured: false,
    createdDaysAgo: 14,
    publishedDaysAgo: 13,
    viewsCount: 287,
  },

  // ── EXPIRED (1 listing — Renewal / Refresh Demo) ─────────────────────────
  {
    slug: "2020-toyota-rav4-2-5-hybrid-izmir-bayrakli",
    sellerEmail: "dealer.izmir@motorbay.com.tr",
    brandSlug: "toyota",
    modelSlug: "rav4",
    trimSlug: "2-5-hybrid-flame",
    title: "2020 Toyota RAV4 2.5 Hybrid Flame — AWD (Expired — Ready to Refresh)",
    description:
      "AWD 2020 Toyota RAV4 Hybrid whose 14-day active window recently expired. Showcases the seller Refresh/Renew workflow on Aegean Premium Auto's dealership dashboard.",
    price: "2320000.00",
    year: 2020,
    mileage: 78400,
    fuelType: FuelType.HYBRID,
    transmission: Transmission.AUTOMATIC,
    bodyType: BodyType.SUV,
    color: "Dark Blue Mica",
    city: "İzmir",
    district: "Bayraklı",
    features: {
      heatedSeats: true,
      laneAssist: true,
      adaptiveCruiseControl: true,
      rearCamera: true,
      powerTailgate: true,
      appleCarPlay: true,
      keylessEntry: true,
    },
    tramerRecordTry: 0,
    damageSummary: "Original paint, zero Tramer record, full hybrid check passed.",
    status: ListingStatus.EXPIRED,
    isFeatured: false,
    createdDaysAgo: 18,
    publishedDaysAgo: 17,
    expiresDaysOffset: -3,
    viewsCount: 264,
  },
];

async function resetDatabase() {
  console.log("[seed] SEED_RESET=true — clearing existing marketplace data...");
  await prisma.$transaction([
    prisma.notification.deleteMany(),
    prisma.adminAuditLog.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.listingEmbedding.deleteMany(),
    prisma.listingImage.deleteMany(),
    prisma.listing.deleteMany(),
    prisma.dealerProfile.deleteMany(),
    prisma.user.deleteMany(),
    prisma.trim.deleteMany(),
    prisma.model.deleteMany(),
    prisma.brand.deleteMany(),
  ]);
  console.log("[seed] Database wiped cleanly.");
}

async function seedCatalog() {
  const brandMap = new Map<string, string>();
  const modelMap = new Map<string, string>();
  const trimMap = new Map<string, string>();

  for (const brandInput of BRANDS_DATA) {
    const logoUrl = resolveBrandLogoUrl(brandInput.slug);
    const brand = await prisma.brand.upsert({
      where: { slug: brandInput.slug },
      update: { name: brandInput.name, logoUrl },
      create: {
        name: brandInput.name,
        slug: brandInput.slug,
        logoUrl,
      },
    });
    brandMap.set(brandInput.slug, brand.id);

    for (const modelInput of brandInput.models) {
      const model = await prisma.model.upsert({
        where: {
          brandId_slug: {
            brandId: brand.id,
            slug: modelInput.slug,
          },
        },
        update: { name: modelInput.name },
        create: {
          brandId: brand.id,
          name: modelInput.name,
          slug: modelInput.slug,
        },
      });
      modelMap.set(`${brandInput.slug}:${modelInput.slug}`, model.id);

      for (const trimInput of modelInput.trims) {
        const trim = await prisma.trim.upsert({
          where: {
            modelId_slug: {
              modelId: model.id,
              slug: trimInput.slug,
            },
          },
          update: { name: trimInput.name },
          create: {
            modelId: model.id,
            name: trimInput.name,
            slug: trimInput.slug,
          },
        });
        trimMap.set(
          `${brandInput.slug}:${modelInput.slug}:${trimInput.slug}`,
          trim.id,
        );
      }
    }
  }

  return { brandMap, modelMap, trimMap };
}

async function seedUsersAndDealers() {
  const dealerSubEndsAt = daysFromNow(30);
  const individualSubEndsAt = daysFromNow(28);

  const adminEmail =
    process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase() ||
    "admin@motorbay.com.tr";
  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD?.trim() || "Admin123!";

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      fullName: "MotorBay Admin",
      phone: "+905300000001",
      role: UserRole.ADMIN,
      isActive: true,
      languagePreference: LanguagePreference.EN,
    },
    create: {
      email: adminEmail,
      passwordHash: hashPassword(adminPassword, "motorbay-admin-salt"),
      fullName: "MotorBay Admin",
      phone: "+905300000001",
      role: UserRole.ADMIN,
      isActive: true,
      languagePreference: LanguagePreference.EN,
    },
  });

  // Dealer 1: Verified + Dealer Pro ACTIVE (Istanbul)
  const dealerIstanbul = await prisma.user.upsert({
    where: { email: "dealer.istanbul@motorbay.com.tr" },
    update: {
      fullName: "Emre Demir",
      phone: "+905321112233",
      role: UserRole.DEALER,
      isActive: true,
    },
    create: {
      email: "dealer.istanbul@motorbay.com.tr",
      passwordHash: hashPassword("Dealer123!", "motorbay-dealer-ist-salt"),
      fullName: "Emre Demir",
      phone: "+905321112233",
      role: UserRole.DEALER,
      isActive: true,
    },
  });

  await prisma.dealerProfile.upsert({
    where: { userId: dealerIstanbul.id },
    update: {
      companyName: "Bosphorus Auto Gallery",
      slug: "bosphorus-auto-gallery",
      taxNumber: "1980452310",
      logoUrl: DEALER_LOGO_URLS["bosphorus-auto-gallery"],
      city: "İstanbul",
      district: "Beşiktaş",
      address: "Barbaros Bulvarı No: 84, Beşiktaş, İstanbul",
      isVerified: true,
      verificationStatus: DealerVerificationStatus.VERIFIED,
      rejectionReason: null,
      stripeCustomerId: "cus_seed_bosphorus_auto",
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      subscriptionEndsAt: dealerSubEndsAt,
    },
    create: {
      userId: dealerIstanbul.id,
      companyName: "Bosphorus Auto Gallery",
      slug: "bosphorus-auto-gallery",
      taxNumber: "1980452310",
      logoUrl: DEALER_LOGO_URLS["bosphorus-auto-gallery"],
      city: "İstanbul",
      district: "Beşiktaş",
      address: "Barbaros Bulvarı No: 84, Beşiktaş, İstanbul",
      isVerified: true,
      verificationStatus: DealerVerificationStatus.VERIFIED,
      stripeCustomerId: "cus_seed_bosphorus_auto",
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      subscriptionEndsAt: dealerSubEndsAt,
    },
  });

  // Dealer 2: Verified + Dealer Pro ACTIVE (Ankara)
  const dealerAnkara = await prisma.user.upsert({
    where: { email: "dealer.ankara@motorbay.com.tr" },
    update: {
      fullName: "Selin Arslan",
      phone: "+905334445566",
      role: UserRole.DEALER,
      isActive: true,
    },
    create: {
      email: "dealer.ankara@motorbay.com.tr",
      passwordHash: hashPassword("Dealer123!", "motorbay-dealer-ank-salt"),
      fullName: "Selin Arslan",
      phone: "+905334445566",
      role: UserRole.DEALER,
      isActive: true,
    },
  });

  await prisma.dealerProfile.upsert({
    where: { userId: dealerAnkara.id },
    update: {
      companyName: "Anatolia Motors",
      slug: "anatolia-motors",
      taxNumber: "6120987451",
      logoUrl: DEALER_LOGO_URLS["anatolia-motors"],
      city: "Ankara",
      district: "Çankaya",
      address: "Turan Güneş Bulvarı No: 42, Çankaya, Ankara",
      isVerified: true,
      verificationStatus: DealerVerificationStatus.VERIFIED,
      rejectionReason: null,
      stripeCustomerId: "cus_seed_anatolia_motors",
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      subscriptionEndsAt: dealerSubEndsAt,
    },
    create: {
      userId: dealerAnkara.id,
      companyName: "Anatolia Motors",
      slug: "anatolia-motors",
      taxNumber: "6120987451",
      logoUrl: DEALER_LOGO_URLS["anatolia-motors"],
      city: "Ankara",
      district: "Çankaya",
      address: "Turan Güneş Bulvarı No: 42, Çankaya, Ankara",
      isVerified: true,
      verificationStatus: DealerVerificationStatus.VERIFIED,
      stripeCustomerId: "cus_seed_anatolia_motors",
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      subscriptionEndsAt: dealerSubEndsAt,
    },
  });

  // Dealer 3: Verified + Free Tier (Izmir)
  const dealerIzmir = await prisma.user.upsert({
    where: { email: "dealer.izmir@motorbay.com.tr" },
    update: {
      fullName: "Kaan Öztürk",
      phone: "+905356667788",
      role: UserRole.DEALER,
      isActive: true,
    },
    create: {
      email: "dealer.izmir@motorbay.com.tr",
      passwordHash: hashPassword("Dealer123!", "motorbay-dealer-izm-salt"),
      fullName: "Kaan Öztürk",
      phone: "+905356667788",
      role: UserRole.DEALER,
      isActive: true,
    },
  });

  await prisma.dealerProfile.upsert({
    where: { userId: dealerIzmir.id },
    update: {
      companyName: "Aegean Premium Auto",
      slug: "aegean-premium-auto",
      taxNumber: "3540821904",
      logoUrl: DEALER_LOGO_URLS["aegean-premium-auto"],
      city: "İzmir",
      district: "Bayraklı",
      address: "Ankara Caddesi No: 118, Bayraklı, İzmir",
      isVerified: true,
      verificationStatus: DealerVerificationStatus.VERIFIED,
      rejectionReason: null,
      subscriptionStatus: SubscriptionStatus.NONE,
      subscriptionEndsAt: null,
    },
    create: {
      userId: dealerIzmir.id,
      companyName: "Aegean Premium Auto",
      slug: "aegean-premium-auto",
      taxNumber: "3540821904",
      logoUrl: DEALER_LOGO_URLS["aegean-premium-auto"],
      city: "İzmir",
      district: "Bayraklı",
      address: "Ankara Caddesi No: 118, Bayraklı, İzmir",
      isVerified: true,
      verificationStatus: DealerVerificationStatus.VERIFIED,
      subscriptionStatus: SubscriptionStatus.NONE,
      subscriptionEndsAt: null,
    },
  });

  // Dealer 4: PENDING verification (Bursa)
  const dealerBursa = await prisma.user.upsert({
    where: { email: "dealer.bursa@motorbay.com.tr" },
    update: {
      fullName: "Burak Şahin",
      phone: "+905368889900",
      role: UserRole.DEALER,
      isActive: true,
    },
    create: {
      email: "dealer.bursa@motorbay.com.tr",
      passwordHash: hashPassword("Dealer123!", "motorbay-dealer-brs-salt"),
      fullName: "Burak Şahin",
      phone: "+905368889900",
      role: UserRole.DEALER,
      isActive: true,
    },
  });

  await prisma.dealerProfile.upsert({
    where: { userId: dealerBursa.id },
    update: {
      companyName: "Marmara Oto Galeri",
      slug: "marmara-oto-galeri",
      taxNumber: "1609348271",
      logoUrl: DEALER_LOGO_URLS["marmara-oto-galeri"],
      city: "Bursa",
      district: "Nilüfer",
      address: "İzmir Yolu Caddesi No: 214, Nilüfer, Bursa",
      isVerified: false,
      verificationStatus: DealerVerificationStatus.PENDING,
      rejectionReason: null,
      subscriptionStatus: SubscriptionStatus.NONE,
      subscriptionEndsAt: null,
    },
    create: {
      userId: dealerBursa.id,
      companyName: "Marmara Oto Galeri",
      slug: "marmara-oto-galeri",
      taxNumber: "1609348271",
      logoUrl: DEALER_LOGO_URLS["marmara-oto-galeri"],
      city: "Bursa",
      district: "Nilüfer",
      address: "İzmir Yolu Caddesi No: 214, Nilüfer, Bursa",
      isVerified: false,
      verificationStatus: DealerVerificationStatus.PENDING,
      subscriptionStatus: SubscriptionStatus.NONE,
      subscriptionEndsAt: null,
    },
  });

  // Dealer 5: REJECTED verification (Antalya)
  const dealerAntalya = await prisma.user.upsert({
    where: { email: "dealer.antalya@motorbay.com.tr" },
    update: {
      fullName: "Deniz Aksoy",
      phone: "+905372223344",
      role: UserRole.DEALER,
      isActive: true,
    },
    create: {
      email: "dealer.antalya@motorbay.com.tr",
      passwordHash: hashPassword("Dealer123!", "motorbay-dealer-ant-salt"),
      fullName: "Deniz Aksoy",
      phone: "+905372223344",
      role: UserRole.DEALER,
      isActive: true,
    },
  });

  await prisma.dealerProfile.upsert({
    where: { userId: dealerAntalya.id },
    update: {
      companyName: "Riviera Auto Trade",
      slug: "riviera-auto-trade",
      taxNumber: "0714589320",
      logoUrl: DEALER_LOGO_URLS["riviera-auto-trade"],
      city: "Antalya",
      district: "Muratpaşa",
      address: "Aspendos Bulvarı No: 63, Muratpaşa, Antalya",
      isVerified: false,
      verificationStatus: DealerVerificationStatus.REJECTED,
      rejectionReason:
        "Tax certificate scan was unreadable and trade registry number did not match. Please upload a clear tax plate and resubmit.",
      subscriptionStatus: SubscriptionStatus.NONE,
      subscriptionEndsAt: null,
    },
    create: {
      userId: dealerAntalya.id,
      companyName: "Riviera Auto Trade",
      slug: "riviera-auto-trade",
      taxNumber: "0714589320",
      logoUrl: DEALER_LOGO_URLS["riviera-auto-trade"],
      city: "Antalya",
      district: "Muratpaşa",
      address: "Aspendos Bulvarı No: 63, Muratpaşa, Antalya",
      isVerified: false,
      verificationStatus: DealerVerificationStatus.REJECTED,
      rejectionReason:
        "Tax certificate scan was unreadable and trade registry number did not match. Please upload a clear tax plate and resubmit.",
      subscriptionStatus: SubscriptionStatus.NONE,
      subscriptionEndsAt: null,
    },
  });

  // Individual Pro Seller
  const individualPro = await prisma.user.upsert({
    where: { email: "mert.aydin@example.com" },
    update: {
      fullName: "Mert Aydın",
      phone: "+905383334455",
      role: UserRole.INDIVIDUAL,
      isActive: true,
      stripeCustomerId: "cus_seed_mert_aydin",
      stripeSubscriptionId: "sub_seed_mert_aydin",
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      subscriptionEndsAt: individualSubEndsAt,
      subscriptionCancelAtPeriodEnd: false,
    },
    create: {
      email: "mert.aydin@example.com",
      passwordHash: hashPassword("User123!", "motorbay-user-mert-salt"),
      fullName: "Mert Aydın",
      phone: "+905383334455",
      role: UserRole.INDIVIDUAL,
      isActive: true,
      stripeCustomerId: "cus_seed_mert_aydin",
      stripeSubscriptionId: "sub_seed_mert_aydin",
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      subscriptionEndsAt: individualSubEndsAt,
      subscriptionCancelAtPeriodEnd: false,
    },
  });

  // Standard Individual Sellers (preserved for E2E & k6)
  const individualOne = await prisma.user.upsert({
    where: { email: "ahmet.yilmaz@example.com" },
    update: {
      fullName: "Ahmet Yılmaz",
      phone: "+905427778899",
      role: UserRole.INDIVIDUAL,
      isActive: true,
    },
    create: {
      email: "ahmet.yilmaz@example.com",
      passwordHash: hashPassword("User123!", "motorbay-user-ahmet-salt"),
      fullName: "Ahmet Yılmaz",
      phone: "+905427778899",
      role: UserRole.INDIVIDUAL,
      isActive: true,
    },
  });

  const individualTwo = await prisma.user.upsert({
    where: { email: "zeynep.kaya@example.com" },
    update: {
      fullName: "Zeynep Kaya",
      phone: "+905559990011",
      role: UserRole.INDIVIDUAL,
      isActive: true,
    },
    create: {
      email: "zeynep.kaya@example.com",
      passwordHash: hashPassword("User123!", "motorbay-user-zeynep-salt"),
      fullName: "Zeynep Kaya",
      phone: "+905559990011",
      role: UserRole.INDIVIDUAL,
      isActive: true,
    },
  });

  return new Map<string, string>([
    [admin.email, admin.id],
    [dealerIstanbul.email, dealerIstanbul.id],
    [dealerAnkara.email, dealerAnkara.id],
    [dealerIzmir.email, dealerIzmir.id],
    [dealerBursa.email, dealerBursa.id],
    [dealerAntalya.email, dealerAntalya.id],
    [individualPro.email, individualPro.id],
    [individualOne.email, individualOne.id],
    [individualTwo.email, individualTwo.id],
  ]);
}

async function seedListingsAndPayments(
  userMap: Map<string, string>,
  brandMap: Map<string, string>,
  modelMap: Map<string, string>,
  trimMap: Map<string, string>,
) {
  const listingIdBySlug = new Map<string, string>();

  // 1. Subscription payments matching @repo/shared pricing constants
  const subPayments = [
    {
      email: "dealer.istanbul@motorbay.com.tr",
      intentId: "pi_seed_sub_bosphorus_auto",
      amount: DEALER_PRO_DEFAULT_PRICE_TRY,
      type: PaymentType.DEALER_SUBSCRIPTION,
      createdAt: daysAgo(12),
    },
    {
      email: "dealer.ankara@motorbay.com.tr",
      intentId: "pi_seed_sub_anatolia_motors",
      amount: DEALER_PRO_DEFAULT_PRICE_TRY,
      type: PaymentType.DEALER_SUBSCRIPTION,
      createdAt: daysAgo(10),
    },
    {
      email: "mert.aydin@example.com",
      intentId: "pi_seed_sub_mert_aydin",
      amount: INDIVIDUAL_PRO_PRICE_TRY,
      type: PaymentType.INDIVIDUAL_SUBSCRIPTION,
      createdAt: daysAgo(7),
    },
  ];

  for (const sub of subPayments) {
    const userId = userMap.get(sub.email);
    if (!userId) throw new Error(`Missing user for payment: ${sub.email}`);
    await prisma.payment.upsert({
      where: { stripePaymentIntentId: sub.intentId },
      update: {
        amount: new Prisma.Decimal(sub.amount.toFixed(2)),
        currency: "TRY",
        type: sub.type,
        status: PaymentStatus.SUCCEEDED,
      },
      create: {
        userId,
        stripePaymentIntentId: sub.intentId,
        amount: new Prisma.Decimal(sub.amount.toFixed(2)),
        currency: "TRY",
        type: sub.type,
        status: PaymentStatus.SUCCEEDED,
        createdAt: sub.createdAt,
      },
    });
  }

  // 2. Seed all 26 listings
  for (const item of LISTINGS_DATA) {
    const sellerId = userMap.get(item.sellerEmail);
    const brandId = brandMap.get(item.brandSlug);
    const modelId = modelMap.get(`${item.brandSlug}:${item.modelSlug}`);
    const trimId = trimMap.get(
      `${item.brandSlug}:${item.modelSlug}:${item.trimSlug}`,
    );
    const imageUrls = CAR_IMAGE_URLS[item.slug];

    if (!sellerId || !brandId || !modelId || !trimId) {
      throw new Error(
        `Missing relational reference while seeding listing ${item.slug}`,
      );
    }
    if (!imageUrls || imageUrls.length === 0) {
      throw new Error(`Missing Cloudinary image URLs for ${item.slug}`);
    }

    const damageReport = buildDamageReportJson(item);
    const createdAt = daysAgo(item.createdDaysAgo);
    const publishedAt =
      item.status === ListingStatus.PUBLISHED ||
      item.status === ListingStatus.SOLD ||
      item.status === ListingStatus.EXPIRED
        ? daysAgo(item.publishedDaysAgo ?? item.createdDaysAgo)
        : null;
    const expiresAt =
      item.expiresDaysOffset !== undefined
        ? daysFromNow(item.expiresDaysOffset)
        : item.status === ListingStatus.PUBLISHED
          ? daysFromNow(item.isFeatured ? 21 : 14)
          : null;
    const featuredUntil =
      item.isFeatured && item.featuredRemainingDays
        ? daysFromNow(item.featuredRemainingDays)
        : null;

    const listing = await prisma.listing.upsert({
      where: { slug: item.slug },
      update: {
        sellerId,
        brandId,
        modelId,
        trimId,
        title: item.title,
        description: item.description,
        price: new Prisma.Decimal(item.price),
        currency: "TRY",
        year: item.year,
        mileage: item.mileage,
        fuelType: item.fuelType,
        transmission: item.transmission,
        bodyType: item.bodyType,
        color: item.color,
        city: item.city,
        district: item.district,
        features: item.features,
        damageReport,
        status: item.status,
        publishedAt,
        expiresAt,
        pendingFeaturedBoost: item.pendingFeaturedBoost ?? false,
        isFeatured: item.isFeatured,
        featuredUntil,
        viewsCount: item.viewsCount,
      },
      create: {
        sellerId,
        brandId,
        modelId,
        trimId,
        title: item.title,
        slug: item.slug,
        description: item.description,
        price: new Prisma.Decimal(item.price),
        currency: "TRY",
        year: item.year,
        mileage: item.mileage,
        fuelType: item.fuelType,
        transmission: item.transmission,
        bodyType: item.bodyType,
        color: item.color,
        city: item.city,
        district: item.district,
        features: item.features,
        damageReport,
        status: item.status,
        publishedAt,
        expiresAt,
        pendingFeaturedBoost: item.pendingFeaturedBoost ?? false,
        isFeatured: item.isFeatured,
        featuredUntil,
        viewsCount: item.viewsCount,
        createdAt,
      },
    });

    listingIdBySlug.set(item.slug, listing.id);

    // Replace listing images idempotently
    await prisma.$transaction([
      prisma.listingImage.deleteMany({ where: { listingId: listing.id } }),
      prisma.listingImage.createMany({
        data: imageUrls.map((url, index) => ({
          listingId: listing.id,
          url,
          displayOrder: index,
          isCover: index === 0,
        })),
      }),
    ]);

    // Build enriched semantic embedding content for PUBLISHED listings
    if (item.status === ListingStatus.PUBLISHED) {
      const seller = await prisma.user.findUnique({
        where: { id: sellerId },
        select: {
          role: true,
          dealerProfile: {
            select: { companyName: true, isVerified: true },
          },
        },
      });
      const brandName =
        BRANDS_DATA.find((b) => b.slug === item.brandSlug)?.name ??
        item.brandSlug;
      const modelInput = BRANDS_DATA.find(
        (b) => b.slug === item.brandSlug,
      )?.models.find((m) => m.slug === item.modelSlug);
      const modelName = modelInput?.name ?? item.modelSlug;
      const trimName =
        modelInput?.trims.find((t) => t.slug === item.trimSlug)?.name ??
        item.trimSlug;

      const enabledFeatures = Object.entries(item.features)
        .filter(([, enabled]) => enabled === true)
        .map(([key]) => key);
      const paintedParts = (damageReport.paintedParts as string[]) ?? [];
      const replacedParts = (damageReport.replacedParts as string[]) ?? [];

      const lines: string[] = [
        item.title,
        `Vehicle: ${[item.year, brandName, modelName, trimName].filter(Boolean).join(" ")}`,
        `Specs: ${item.color} | ${item.fuelType} | ${item.transmission} | ${item.bodyType}`,
        `Location & Price: ${item.city}, ${item.district} | ${item.mileage} km | ${item.price} TRY`,
      ];

      if (seller?.dealerProfile?.companyName) {
        lines.push(
          `Seller: ${seller.dealerProfile.isVerified ? "Verified Dealership" : "Dealership"} (${seller.dealerProfile.companyName})`,
        );
      } else if (seller?.role) {
        lines.push(
          `Seller: ${seller.role === "DEALER" ? "Dealership" : "Individual Seller"}`,
        );
      }

      if (enabledFeatures.length > 0) {
        lines.push(`Features: ${enabledFeatures.join(", ")}`);
      }

      if (
        item.tramerRecordTry === 0 &&
        paintedParts.length === 0 &&
        replacedParts.length === 0
      ) {
        lines.push("Tramer: 0 TRY (accident-free / tramersiz)");
      } else {
        lines.push(`Tramer: ${item.tramerRecordTry} TRY`);
        if (paintedParts.length > 0) {
          lines.push(`Painted parts: ${paintedParts.join(", ")}`);
        }
        if (replacedParts.length > 0) {
          lines.push(`Replaced parts: ${replacedParts.join(", ")}`);
        }
      }

      if (item.damageSummary) {
        lines.push(`Damage summary: ${item.damageSummary}`);
      }

      lines.push(item.description);

      await prisma.listingEmbedding.upsert({
        where: { listingId: listing.id },
        update: { content: lines.join("\n") },
        create: {
          listingId: listing.id,
          content: lines.join("\n"),
        },
      });
    }

    // Boost payment for featured listings
    if (item.isFeatured) {
      await prisma.payment.upsert({
        where: { stripePaymentIntentId: `pi_seed_boost_${item.slug}` },
        update: {
          userId: sellerId,
          listingId: listing.id,
          amount: new Prisma.Decimal(BOOST_PRICE_TRY.toFixed(2)),
          currency: "TRY",
          type: PaymentType.LISTING_BOOST,
          status: PaymentStatus.SUCCEEDED,
        },
        create: {
          userId: sellerId,
          listingId: listing.id,
          stripePaymentIntentId: `pi_seed_boost_${item.slug}`,
          amount: new Prisma.Decimal(BOOST_PRICE_TRY.toFixed(2)),
          currency: "TRY",
          type: PaymentType.LISTING_BOOST,
          status: PaymentStatus.SUCCEEDED,
          createdAt: daysAgo(item.publishedDaysAgo ?? 2),
        },
      });
    }

    // Pre-paid Publish + Boost bundle for pending BMW 520i
    if (item.pendingFeaturedBoost) {
      const bundleAmount = LISTING_PUBLISH_PRICE_TRY + BOOST_PRICE_TRY;
      const bundlePayment = await prisma.payment.upsert({
        where: { stripePaymentIntentId: `pi_seed_pubboost_${item.slug}` },
        update: {
          userId: sellerId,
          listingId: listing.id,
          amount: new Prisma.Decimal(bundleAmount.toFixed(2)),
          currency: "TRY",
          type: PaymentType.LISTING_PUBLISH_AND_BOOST,
          status: PaymentStatus.SUCCEEDED,
        },
        create: {
          userId: sellerId,
          listingId: listing.id,
          stripePaymentIntentId: `pi_seed_pubboost_${item.slug}`,
          amount: new Prisma.Decimal(bundleAmount.toFixed(2)),
          currency: "TRY",
          type: PaymentType.LISTING_PUBLISH_AND_BOOST,
          status: PaymentStatus.SUCCEEDED,
          createdAt: daysAgo(0, 3),
        },
      });

      await prisma.listing.update({
        where: { id: listing.id },
        data: { activeSubmissionPaymentId: bundlePayment.id },
      });
    }
  }

  // Additional realistic publish + refunded payments for /admin/payments variety
  const ahmetId = userMap.get("ahmet.yilmaz@example.com")!;
  const zeynepId = userMap.get("zeynep.kaya@example.com")!;
  const passatId = listingIdBySlug.get(
    "2021-volkswagen-passat-1-5-tsi-elegance-izmir-bornova",
  )!;
  const corollaId = listingIdBySlug.get(
    "2022-toyota-corolla-1-8-hybrid-flame-istanbul-kadikoy",
  )!;

  await prisma.payment.upsert({
    where: { stripePaymentIntentId: "pi_seed_publish_passat" },
    update: {
      userId: ahmetId,
      listingId: passatId,
      amount: new Prisma.Decimal(LISTING_PUBLISH_PRICE_TRY.toFixed(2)),
      currency: "TRY",
      type: PaymentType.LISTING_PUBLISH,
      status: PaymentStatus.SUCCEEDED,
    },
    create: {
      userId: ahmetId,
      listingId: passatId,
      stripePaymentIntentId: "pi_seed_publish_passat",
      amount: new Prisma.Decimal(LISTING_PUBLISH_PRICE_TRY.toFixed(2)),
      currency: "TRY",
      type: PaymentType.LISTING_PUBLISH,
      status: PaymentStatus.SUCCEEDED,
      createdAt: daysAgo(7),
    },
  });

  await prisma.payment.upsert({
    where: { stripePaymentIntentId: "pi_seed_refunded_corolla_try" },
    update: {
      userId: zeynepId,
      listingId: corollaId,
      amount: new Prisma.Decimal(LISTING_PUBLISH_PRICE_TRY.toFixed(2)),
      currency: "TRY",
      type: PaymentType.LISTING_PUBLISH,
      status: PaymentStatus.REFUNDED,
      stripeRefundId: "re_seed_corolla_cancelled",
      refundedAt: daysAgo(2),
    },
    create: {
      userId: zeynepId,
      listingId: corollaId,
      stripePaymentIntentId: "pi_seed_refunded_corolla_try",
      amount: new Prisma.Decimal(LISTING_PUBLISH_PRICE_TRY.toFixed(2)),
      currency: "TRY",
      type: PaymentType.LISTING_PUBLISH,
      status: PaymentStatus.REFUNDED,
      stripeRefundId: "re_seed_corolla_cancelled",
      refundedAt: daysAgo(2),
      createdAt: daysAgo(3),
    },
  });

  return listingIdBySlug;
}

async function seedNotificationsAndAuditLogs(
  userMap: Map<string, string>,
  listingIdBySlug: Map<string, string>,
) {
  const existingNotifCount = await prisma.notification.count();
  if (existingNotifCount === 0) {
    const notifications: Array<{
      email: string;
      type: NotificationType;
      title: string;
      message: string;
      actionUrl: string;
      isRead: boolean;
      createdAt: Date;
    }> = [
      {
        email: "dealer.istanbul@motorbay.com.tr",
        type: NotificationType.LISTING_BOOSTED,
        title: "7-Day Boost Activated",
        message:
          "Your 2023 Porsche Taycan 4S Performance Plus is now featured in the MotorBay Boost Engine spotlight rotation.",
        actionUrl: "/listings/2023-porsche-taycan-4s-istanbul-besiktas",
        isRead: false,
        createdAt: daysAgo(0, 6),
      },
      {
        email: "dealer.istanbul@motorbay.com.tr",
        type: NotificationType.LISTING_SUBMITTED,
        title: "Listing Submitted for Review",
        message:
          "Your 2023 BMW 520i Executive M Sport (Publish + Boost bundle) is pending admin approval.",
        actionUrl: "/dealerships/my",
        isRead: false,
        createdAt: daysAgo(0, 3),
      },
      {
        email: "dealer.ankara@motorbay.com.tr",
        type: NotificationType.DEALER_APPROVED,
        title: "Dealership Verified",
        message:
          "Anatolia Motors carries the Verified Dealership badge across all marketplace listings.",
        actionUrl: "/dealerships/my",
        isRead: true,
        createdAt: daysAgo(9),
      },
      {
        email: "dealer.izmir@motorbay.com.tr",
        type: NotificationType.LISTING_EXPIRED,
        title: "Listing Expired",
        message:
          "Your 2020 Toyota RAV4 2.5 Hybrid Flame has expired after 14 days. Refresh it anytime from your dealership hub.",
        actionUrl: "/dealerships/my",
        isRead: false,
        createdAt: daysAgo(3),
      },
      {
        email: "dealer.antalya@motorbay.com.tr",
        type: NotificationType.DEALER_REJECTED,
        title: "Verification Needs Attention",
        message:
          "Riviera Auto Trade verification was declined: Tax certificate scan was unreadable and trade registry number did not match.",
        actionUrl: "/dealerships/my",
        isRead: false,
        createdAt: daysAgo(2),
      },
      {
        email: "mert.aydin@example.com",
        type: NotificationType.SUBSCRIPTION_RENEWED,
        title: "Individual Pro Active",
        message:
          "Your Individual Pro subscription is active. Enjoy fee-free publishing and higher AI Concierge daily limits.",
        actionUrl: "/dashboard?tab=billing",
        isRead: true,
        createdAt: daysAgo(7),
      },
      {
        email: "ahmet.yilmaz@example.com",
        type: NotificationType.LISTING_APPROVED,
        title: "Listing Approved & Live",
        message:
          "Your 2021 Volkswagen Passat 1.5 TSI Elegance is now live on the MotorBay marketplace.",
        actionUrl: "/listings/2021-volkswagen-passat-1-5-tsi-elegance-izmir-bornova",
        isRead: true,
        createdAt: daysAgo(7),
      },
      {
        email: "ahmet.yilmaz@example.com",
        type: NotificationType.LISTING_SUBMITTED,
        title: "Pending Admin Approval",
        message:
          "Your 2022 Toyota C-HR 1.8 Hybrid Passion X-Sport has entered the moderation queue.",
        actionUrl: "/dashboard?tab=listings",
        isRead: false,
        createdAt: daysAgo(1),
      },
      {
        email: "zeynep.kaya@example.com",
        type: NotificationType.LISTING_APPROVED,
        title: "Listing Published",
        message:
          "Your 2022 Toyota Corolla 1.8 Hybrid Flame X-Pack is now visible to buyers.",
        actionUrl: "/listings/2022-toyota-corolla-1-8-hybrid-flame-istanbul-kadikoy",
        isRead: false,
        createdAt: daysAgo(4),
      },
    ];

    await prisma.notification.createMany({
      data: notifications.map((n) => ({
        userId: userMap.get(n.email)!,
        type: n.type,
        title: n.title,
        message: n.message,
        actionUrl: n.actionUrl,
        isRead: n.isRead,
        readAt: n.isRead ? new Date(n.createdAt.getTime() + HOUR_MS) : null,
        createdAt: n.createdAt,
      })),
    });
  }

  const existingAuditCount = await prisma.adminAuditLog.count();
  if (existingAuditCount === 0) {
    const adminId = userMap.get(
      process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase() ||
        "admin@motorbay.com.tr",
    )!;
    const taycanId = listingIdBySlug.get(
      "2023-porsche-taycan-4s-istanbul-besiktas",
    )!;
    const bmw320Id = listingIdBySlug.get(
      "2024-bmw-320i-m-sport-istanbul-besiktas",
    )!;
    const modelYId = listingIdBySlug.get(
      "2024-tesla-model-y-long-range-ankara-cankaya",
    )!;
    const passatId = listingIdBySlug.get(
      "2021-volkswagen-passat-1-5-tsi-elegance-izmir-bornova",
    )!;
    const rivieraDealer = await prisma.dealerProfile.findUnique({
      where: { slug: "riviera-auto-trade" },
      select: { id: true },
    });
    const aegeanDealer = await prisma.dealerProfile.findUnique({
      where: { slug: "aegean-premium-auto" },
      select: { id: true },
    });

    await prisma.adminAuditLog.createMany({
      data: [
        {
          adminId,
          action: "LISTING_APPROVED",
          targetType: "Listing",
          targetId: taycanId,
          metadata: { title: "2023 Porsche Taycan 4S Performance Plus" },
          createdAt: daysAgo(1),
        },
        {
          adminId,
          action: "LISTING_FEATURED_TOGGLED",
          targetType: "Listing",
          targetId: taycanId,
          metadata: {
            title: "2023 Porsche Taycan 4S Performance Plus",
            isFeatured: true,
          },
          createdAt: daysAgo(0, 6),
        },
        {
          adminId,
          action: "LISTING_APPROVED",
          targetType: "Listing",
          targetId: bmw320Id,
          metadata: { title: "2024 BMW 320i M Sport" },
          createdAt: daysAgo(1, 8),
        },
        {
          adminId,
          action: "LISTING_APPROVED",
          targetType: "Listing",
          targetId: modelYId,
          metadata: { title: "2024 Tesla Model Y Long Range Dual Motor" },
          createdAt: daysAgo(2),
        },
        {
          adminId,
          action: "DEALER_UNVERIFIED",
          targetType: "DealerProfile",
          targetId: rivieraDealer?.id ?? "riviera-auto-trade",
          metadata: {
            companyName: "Riviera Auto Trade",
            rejectionReason:
              "Tax certificate scan was unreadable and trade registry number did not match.",
          },
          createdAt: daysAgo(2, 4),
        },
        {
          adminId,
          action: "DEALER_VERIFIED",
          targetType: "DealerProfile",
          targetId: aegeanDealer?.id ?? "aegean-premium-auto",
          metadata: { companyName: "Aegean Premium Auto" },
          createdAt: daysAgo(5),
        },
        {
          adminId,
          action: "LISTING_APPROVED",
          targetType: "Listing",
          targetId: passatId,
          metadata: { title: "2021 Volkswagen Passat 1.5 TSI Elegance" },
          createdAt: daysAgo(7),
        },
      ],
    });
  }
}

async function main(): Promise<void> {
  console.log("[seed] Starting MotorBay showcase database seed...");

  if (process.env.SEED_RESET === "true") {
    await resetDatabase();
  }

  const { brandMap, modelMap, trimMap } = await seedCatalog();
  const userMap = await seedUsersAndDealers();
  const listingIdBySlug = await seedListingsAndPayments(
    userMap,
    brandMap,
    modelMap,
    trimMap,
  );
  await seedNotificationsAndAuditLogs(userMap, listingIdBySlug);

  const [
    brandsCount,
    modelsCount,
    trimsCount,
    usersCount,
    dealersCount,
    listingsCount,
    imagesCount,
    paymentsCount,
    notificationsCount,
    auditLogsCount,
  ] = await Promise.all([
    prisma.brand.count(),
    prisma.model.count(),
    prisma.trim.count(),
    prisma.user.count(),
    prisma.dealerProfile.count(),
    prisma.listing.count(),
    prisma.listingImage.count(),
    prisma.payment.count(),
    prisma.notification.count(),
    prisma.adminAuditLog.count(),
  ]);

  console.log("[seed] Showcase seed completed successfully:", {
    brands: brandsCount,
    models: modelsCount,
    trims: trimsCount,
    users: usersCount,
    dealers: dealersCount,
    listings: listingsCount,
    images: imagesCount,
    payments: paymentsCount,
    notifications: notificationsCount,
    auditLogs: auditLogsCount,
  });
}

main()
  .catch((error: unknown) => {
    console.error("[seed] Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
