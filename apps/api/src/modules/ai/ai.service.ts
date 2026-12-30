import {
  LanguagePreference,
  UserRole,
  type AiChatParsedInput,
  type AiChatQuotaDto,
  type AiChatResponseDto,
  type AiListingCardDto,
  type AiNavigationActionDto,
  type AiQuotaResponseDto,
} from "@repo/shared";
import { env, resolveEffectiveAiProvider } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { getAiProvider } from "../../providers/ai/index.js";
import { buildMotorBaySystemPrompt } from "./ai.prompt.js";
import { getAiQuotaSnapshot, recordGlobalAiTokens } from "./ai.rate-limit.js";
import { validateAndNormalizeActionHref } from "./ai.sitemap.js";
import {
  AI_TOOL_DECLARATIONS,
  createAiToolExecutionContext,
  dispatchAiToolCall,
} from "./ai.tools.js";

function looksTurkish(text: string): boolean {
  if (/[ğüşöçıİĞÜŞÖÇ]/.test(text)) {
    return true;
  }
  const lower = ` ${text.toLowerCase()} `;
  const markers = [
    " araç ",
    " araba ",
    " ilan ",
    " fiyat ",
    " tramer ",
    " hasar ",
    " boyalı ",
    " değişen ",
    " otomatik ",
    " hibrit ",
    " benzin ",
    " dizel ",
    " galeri ",
    " nasıl ",
    " öner ",
    " bütçe ",
    " merhaba ",
    " selam ",
  ];
  return markers.some((m) => lower.includes(m));
}

function looksEnglish(text: string): boolean {
  if (/[ğüşöçıİĞÜŞÖÇ]/.test(text)) {
    return false;
  }
  const lower = ` ${text.toLowerCase()} `;
  const markers = [
    " car ",
    " cars ",
    " listing ",
    " listings ",
    " advert ",
    " adverts ",
    " price ",
    " dealer ",
    " dealers ",
    " dealership ",
    " how ",
    " what ",
    " find ",
    " show ",
    " compare ",
    " under ",
    " hello ",
    " summarize ",
    " damage ",
    " accident ",
  ];
  return markers.some((m) => lower.includes(m));
}

function extractMentionedSlugs(
  text: string,
  candidates: Map<string, AiListingCardDto>,
): string[] {
  const found: string[] = [];
  for (const slug of candidates.keys()) {
    if (text.includes(slug) && !found.includes(slug)) {
      found.push(slug);
    }
  }
  return found;
}

function extractValidatedMarkdownActions(
  text: string,
  userRole: UserRole,
  existingHrefs: Set<string>,
): AiNavigationActionDto[] {
  const extracted: AiNavigationActionDto[] = [];
  const regex = /\[([^\]\r\n]{2,52})\]\((\/[^)\s]{1,300})\)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (extracted.length >= 3) break;
    const label = match[1]!.trim();
    const rawHref = match[2]!.trim();
    const validated = validateAndNormalizeActionHref(rawHref, userRole);
    if (!validated) continue;
    // Listing detail links are already rendered as rich vehicle cards; keep route & filter links as action chips
    if (validated.kind === "listing") continue;
    if (existingHrefs.has(validated.href)) continue;

    existingHrefs.add(validated.href);
    extracted.push({
      label,
      href: validated.href,
      kind: validated.kind,
    });
  }

  return extracted;
}

export async function getAiQuotaStatus(params: {
  userId: string;
  userRole: UserRole;
}): Promise<AiQuotaResponseDto> {
  const provider = getAiProvider();
  const [quota, ready] = await Promise.all([
    getAiQuotaSnapshot(params.userId, params.userRole),
    provider.isAvailable(),
  ]);

  return {
    quota,
    provider: resolveEffectiveAiProvider(env),
    ready,
  };
}

export async function generateAiChatReply(params: {
  userId: string;
  userRole: UserRole;
  input: AiChatParsedInput;
  quota?: AiChatQuotaDto;
}): Promise<AiChatResponseDto> {
  const quota =
    params.quota ?? (await getAiQuotaSnapshot(params.userId, params.userRole));
  const provider = getAiProvider();
  const effectiveProvider = resolveEffectiveAiProvider(env);
  const ready = await provider.isAvailable();

  // Determine preferred UI language
  let preferredLanguage: LanguagePreference =
    params.input.language ?? LanguagePreference.EN;

  if (!params.input.language) {
    const user = await prisma.user.findUnique({
      where: { id: params.userId },
      select: { languagePreference: true },
    });
    if (user?.languagePreference) {
      preferredLanguage = user.languagePreference as LanguagePreference;
    }
  }

  const replyIsTurkish = looksTurkish(params.input.message)
    ? true
    : looksEnglish(params.input.message)
      ? false
      : preferredLanguage === LanguagePreference.TR;

  if (!ready) {
    return {
      reply: replyIsTurkish
        ? "MotorBay Asistanı şu anda yapılandırılmamış durumda. Yönetici GEMINI_API_KEY tanımladığında canlı araç arama ve platform rehberi otomatik olarak devreye girecektir."
        : "MotorBay Assistant is currently not configured. Once GEMINI_API_KEY is enabled on the API server, live advert search and concierge guidance will activate automatically.",
      provider: effectiveProvider,
      ready: false,
      listings: [],
      actions: [],
      quota,
    };
  }

  const systemInstruction = buildMotorBaySystemPrompt({
    userRole: params.userRole,
    quotaTier: quota.tier,
    language: preferredLanguage,
    pageContext: params.input.pageContext,
  });

  const toolCtx = createAiToolExecutionContext(
    params.userId,
    params.userRole,
    provider,
  );

  const result = await provider.generateChatWithTools({
    message: params.input.message,
    history: params.input.history,
    systemInstruction,
    tools: AI_TOOL_DECLARATIONS,
    executeTool: (call) => dispatchAiToolCall(call, toolCtx),
    maxOutputTokens: env.AI_MAX_OUTPUT_TOKENS,
    maxToolRounds: env.AI_MAX_TOOL_ROUNDS,
  });

  void recordGlobalAiTokens(result.usage.totalTokens);

  // Deterministically hydrate rich vehicle suggestion cards from verified DB tool outputs only
  const listings: AiListingCardDto[] = [];
  const mentionedSlugs = extractMentionedSlugs(
    result.text,
    toolCtx.candidateListings,
  ).filter((slug) => slug !== params.input.pageContext?.listingSlug);

  const chosenSlugs =
    toolCtx.highlightedSlugs.length > 0
      ? toolCtx.highlightedSlugs
      : mentionedSlugs.length > 0
        ? mentionedSlugs.slice(0, 4)
        : toolCtx.searchResultOrder
            .filter((slug) => slug !== params.input.pageContext?.listingSlug)
            .slice(0, 3);

  for (const slug of chosenSlugs) {
    if (listings.length >= 4) break;
    const card = toolCtx.candidateListings.get(slug);
    if (card) {
      listings.push(card);
    }
  }

  // Deterministically assemble validated navigation/filter action chips
  const actions: AiNavigationActionDto[] = [...toolCtx.highlightedActions];
  const seenHrefs = new Set<string>(actions.map((a) => a.href));

  if (actions.length < 3 && result.text) {
    const markdownActions = extractValidatedMarkdownActions(
      result.text,
      params.userRole,
      seenHrefs,
    );
    for (const action of markdownActions) {
      if (actions.length >= 3) break;
      actions.push(action);
    }
  }

  if (
    actions.length < 3 &&
    toolCtx.lastBrowseFilterHref &&
    !seenHrefs.has(toolCtx.lastBrowseFilterHref)
  ) {
    const validated = validateAndNormalizeActionHref(
      toolCtx.lastBrowseFilterHref,
      params.userRole,
    );
    if (validated && !seenHrefs.has(validated.href)) {
      seenHrefs.add(validated.href);
      actions.push({
        label: replyIsTurkish
          ? "Eşleşen araçları filtrele"
          : "View matching cars",
        href: validated.href,
        kind: validated.kind,
      });
    }
  }

  const fallbackReply = replyIsTurkish
    ? "İsteğinize göre MotorBay ilanlarını kontrol ettim. Aşağıdaki araç kartlarına ve hızlı bağlantılara göz atabilirsiniz."
    : "I checked live MotorBay adverts for your request. You can explore the matched vehicles and quick links below.";

  return {
    reply: result.text || fallbackReply,
    provider: effectiveProvider,
    ready: true,
    listings,
    actions: actions.slice(0, 3),
    quota,
  };
}
