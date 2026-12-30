import { LanguagePreference } from "@repo/shared";
import { en } from "./en";
import { tr } from "./tr";
import type { TranslationDictionary } from "./types";

export const dictionaries: Record<LanguagePreference, TranslationDictionary> = {
  [LanguagePreference.EN]: en,
  [LanguagePreference.TR]: tr,
};

export function getDictionary(
  language: LanguagePreference = LanguagePreference.EN,
): TranslationDictionary {
  return dictionaries[language] ?? en;
}

export function interpolate(
  template: string,
  params: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = params[key];
    return value !== undefined ? String(value) : match;
  });
}

export { en, tr, type TranslationDictionary };
