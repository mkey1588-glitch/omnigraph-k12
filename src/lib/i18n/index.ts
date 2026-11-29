import type {
  CommonMisconception,
  GeneratedChoice,
  GeneratedQuestionInstance,
  InteractiveWidgetConfig,
  LocaleCode,
  LocalizedText,
  RegionalAlignmentRecord,
  RegionCode,
  RegionMetadata,
  ScaffoldStep,
  TriLocaleText,
} from "@/types/taxonomy";
import { ALL_CANONICAL_TOPICS } from "@/data/canonical-graph";
import { toTraditionalChinese, findSimplifiedOnlyChars } from "./s2tw";
import {
  LOCALE_OPTIONS,
  REGION_NAME_BY_LOCALE,
  SEED_ASSIGNMENT_I18N,
  SEED_AUDIT_PREVIEW_EN,
  SEED_AUDIT_PREVIEW_I18N,
  SEED_CLASSROOM_I18N,
  SEED_CUSTOM_QUESTION_EXPL_EN,
  SEED_CUSTOM_QUESTION_EXPL_I18N,
  SEED_PACT_REWARD_I18N,
  SEED_RELATIONSHIP_I18N,
  SEED_USER_I18N,
  getLocalizedGradeLabel,
  getLocalizedRegionProfile,
  getRegionDisplayName,
  type LocaleOption,
  type LocalizedRegionProfile,
} from "./regions-and-entities";

export {
  toTraditionalChinese,
  findSimplifiedOnlyChars,
  LOCALE_OPTIONS,
  REGION_NAME_BY_LOCALE,
  SEED_ASSIGNMENT_I18N,
  SEED_AUDIT_PREVIEW_EN,
  SEED_AUDIT_PREVIEW_I18N,
  SEED_CLASSROOM_I18N,
  SEED_CUSTOM_QUESTION_EXPL_EN,
  SEED_CUSTOM_QUESTION_EXPL_I18N,
  SEED_PACT_REWARD_I18N,
  SEED_RELATIONSHIP_I18N,
  SEED_USER_I18N,
  getLocalizedGradeLabel,
  getLocalizedRegionProfile,
  getRegionDisplayName,
  type LocaleOption,
  type LocalizedRegionProfile,
};

export interface UiCopy {
  zh: string;
  en: string;
  ja: string;
  ko: string;
  ms: string;
  tw?: string;
}

export function c(
  zh: string,
  en: string,
  ja: string,
  ko: string,
  ms: string,
  tw?: string
): UiCopy {
  return { zh, en, ja, ko, ms, tw };
}

export function uiPick(locale: LocaleCode, copy: UiCopy): string {
  switch (locale) {
    case "zh-CN":
      return copy.zh;
    case "zh-TW":
      return copy.tw ?? toTraditionalChinese(copy.zh);
    case "en":
      return copy.en;
    case "ja":
      return copy.ja;
    case "ko":
      return copy.ko;
    case "ms":
      return copy.ms;
    default:
      return copy.en;
  }
}

export function biPick(
  locale: LocaleCode,
  zh: string | undefined,
  en: string | undefined
): string {
  const safeZh = zh ?? "";
  const safeEn = en ?? "";
  if (locale === "zh-CN") return safeZh || safeEn;
  if (locale === "zh-TW") return toTraditionalChinese(safeZh) || safeEn;
  return safeEn || safeZh;
}

/**
 * Core LocalizedText resolver with strict zero-Chinese-leakage guarantees across all 6 locales.
 */
export function localizeText(
  text: LocalizedText | undefined,
  locale: LocaleCode,
  bilingual = false,
  regionCode?: RegionCode
): string {
  if (!text) return "";

  let primary = "";
  switch (locale) {
    case "zh-CN":
      primary = text["zh-CN"] || text.en;
      break;
    case "zh-TW":
      primary = text["zh-TW"] || toTraditionalChinese(text["zh-CN"]) || text.en;
      break;
    case "en":
      primary = text.en;
      break;
    case "ja":
      primary = text.ja || text.en;
      break;
    case "ko":
      primary = text.ko || text.en;
      break;
    case "ms":
      primary = text.ms || text.en;
      break;
    default:
      primary = text.en;
  }

  if (!bilingual) {
    return primary;
  }

  // Optional clean bilingual pairing ONLY when explicitly toggled ON
  if (locale !== "en") {
    if (text.en && !primary.toLowerCase().includes(text.en.toLowerCase())) {
      return `${primary} · ${text.en}`;
    }
    return primary;
  }

  // When locale === "en" and bilingual === true: only pair with the active region's local script
  if (regionCode === "HK" || regionCode === "TW") {
    const tw = text["zh-TW"] || toTraditionalChinese(text["zh-CN"]);
    return tw && tw !== primary ? `${primary} · ${tw}` : primary;
  }
  if (regionCode === "CN" || regionCode === "SG") {
    const cn = text["zh-CN"];
    return cn && cn !== primary ? `${primary} · ${cn}` : primary;
  }
  if (regionCode === "JP" && text.ja) {
    return `${primary} · ${text.ja}`;
  }
  if (regionCode === "KR" && text.ko) {
    return `${primary} · ${text.ko}`;
  }
  if (regionCode === "MY" && text.ms && text.ms !== primary) {
    return `${primary} · ${text.ms}`;
  }
  return primary;
}

const HAS_CJK_RE = /[\u3400-\u9FFF]/;
const HAS_KANA_RE = /[\u3040-\u30FF]/;
const HAS_HANGUL_RE = /[\uAC00-\uD7AF]/;

/**
 * Chinese-only function words / phrases written in Kanji shared with Traditional/Japanese
 * so they are reliably flagged as foreign in Japanese (`ja`) locale even without Simplified-only code points.
 */
const CHINESE_ONLY_PHRASE_FOR_JA_RE =
  /不知道|无法|無法|因为|因為|所以|没有|沒有|这里|這裡|我们|我們|这个|這個|什么|什麼|怎么|怎麼|为什么|為什麼|哪裡|哪里|待訂正|待订正|未作答/;

export function hasForeignScriptForLocale(
  str: string,
  locale: LocaleCode,
  sourceRegion?: RegionCode
): boolean {
  if (!str) return false;
  if (locale === "en" || locale === "ms") {
    return HAS_CJK_RE.test(str) || HAS_KANA_RE.test(str) || HAS_HANGUL_RE.test(str);
  }
  if (locale === "ja") {
    // For non-JP regions (CN, HK, TW, KR), ANY CJK or Hangul in chapter/edition is Chinese or Korean — must localize!
    if (sourceRegion && sourceRegion !== "JP") {
      return HAS_CJK_RE.test(str) || HAS_HANGUL_RE.test(str);
    }
    return (
      HAS_HANGUL_RE.test(str) ||
      findSimplifiedOnlyChars(str).length > 0 ||
      CHINESE_ONLY_PHRASE_FOR_JA_RE.test(str)
    );
  }
  if (locale === "ko") {
    return HAS_CJK_RE.test(str) || HAS_KANA_RE.test(str);
  }
  if (locale === "zh-CN") {
    // Reject Japanese Kana, Korean Hangul, and JP/KR region native strings
    if (sourceRegion === "JP" || sourceRegion === "KR") {
      return HAS_CJK_RE.test(str) || HAS_KANA_RE.test(str) || HAS_HANGUL_RE.test(str);
    }
    return HAS_KANA_RE.test(str) || HAS_HANGUL_RE.test(str);
  }
  if (locale === "zh-TW") {
    // Never run s2tw on Japanese or Korean strings!
    if (sourceRegion === "JP" || sourceRegion === "KR") {
      return HAS_CJK_RE.test(str) || HAS_KANA_RE.test(str) || HAS_HANGUL_RE.test(str);
    }
    return HAS_KANA_RE.test(str) || HAS_HANGUL_RE.test(str);
  }
  return false;
}

export function localizeAlignment(
  aln: RegionalAlignmentRecord | undefined,
  topic: { baselineGrade: number; title: LocalizedText } | undefined,
  reg: RegionMetadata | undefined,
  locale: LocaleCode
): RegionalAlignmentRecord | undefined {
  if (!aln) return undefined;

  // Native passthrough ONLY when UI locale matches the region's native script
  if (locale === "zh-CN" && aln.regionCode === "CN") return aln;
  if (locale === "zh-TW" && (aln.regionCode === "TW" || aln.regionCode === "HK")) {
    return {
      ...aln,
      localStageLabel: toTraditionalChinese(aln.localStageLabel),
      textbookEdition: toTraditionalChinese(aln.textbookEdition),
      localChapterTitle: toTraditionalChinese(aln.localChapterTitle),
      regionalNote: aln.regionalNote ? toTraditionalChinese(aln.regionalNote) : undefined,
    };
  }
  if (locale === "ja" && aln.regionCode === "JP") return aln;
  if (locale === "ko" && aln.regionCode === "KR") return aln;

  // Cross-Chinese clean conversion: CN -> zh-TW
  if (locale === "zh-TW" && aln.regionCode === "CN") {
    return {
      ...aln,
      localStageLabel: toTraditionalChinese(aln.localStageLabel),
      textbookEdition: toTraditionalChinese(aln.textbookEdition),
      localChapterTitle: toTraditionalChinese(aln.localChapterTitle),
      regionalNote: aln.regionalNote ? toTraditionalChinese(aln.regionalNote) : undefined,
    };
  }

  // HK / TW viewed under Simplified Chinese (`zh-CN`): use clean Simplified labels
  if (locale === "zh-CN" && (aln.regionCode === "HK" || aln.regionCode === "TW")) {
    const prof = reg ? getLocalizedRegionProfile(reg, "zh-CN", toTraditionalChinese) : undefined;
    return {
      ...aln,
      localStageLabel: getLocalizedGradeLabel(reg, aln.localGrade, "zh-CN", toTraditionalChinese),
      textbookEdition: prof ? prof.curriculumName : aln.standardCode,
      localChapterTitle: topic ? topic.title["zh-CN"] : aln.standardCode,
      regionalNote: undefined,
    };
  }

  const cleanStage = getLocalizedGradeLabel(reg, aln.localGrade, locale, toTraditionalChinese);

  const rawEdition = locale === "zh-TW" && !hasForeignScriptForLocale(aln.textbookEdition, locale, aln.regionCode)
    ? toTraditionalChinese(aln.textbookEdition)
    : aln.textbookEdition;

  const cleanEdition = hasForeignScriptForLocale(aln.textbookEdition, locale, aln.regionCode)
    ? reg
      ? getLocalizedRegionProfile(reg, locale, toTraditionalChinese).curriculumName
      : aln.standardCode
    : rawEdition;

  const rawChapter = locale === "zh-TW" && !hasForeignScriptForLocale(aln.localChapterTitle, locale, aln.regionCode)
    ? toTraditionalChinese(aln.localChapterTitle)
    : aln.localChapterTitle;

  const cleanChapter = hasForeignScriptForLocale(aln.localChapterTitle, locale, aln.regionCode)
    ? topic
      ? localizeText(topic.title, locale, false)
      : aln.standardCode
    : rawChapter;

  const cleanNote =
    aln.regionalNote && !hasForeignScriptForLocale(aln.regionalNote, locale, aln.regionCode)
      ? locale === "zh-TW"
        ? toTraditionalChinese(aln.regionalNote)
        : aln.regionalNote
      : undefined;

  return {
    ...aln,
    localStageLabel: cleanStage,
    textbookEdition: cleanEdition,
    localChapterTitle: cleanChapter,
    regionalNote: cleanNote,
  };
}

/**
 * Picks the native ja / ko / ms variant of an item-bank string, falling back to English.
 */
export function triPick(
  locale: LocaleCode,
  i18n: TriLocaleText | undefined,
  en: string
): string {
  if (locale === "ja" || locale === "ko" || locale === "ms") {
    const native = i18n?.[locale];
    if (native && native.trim() !== "") return native;
  }
  return en;
}

export function localizePrompt(
  inst: GeneratedQuestionInstance,
  locale: LocaleCode,
  bilingual = false
): string {
  const zh = locale === "zh-TW"
    ? inst.promptZhTw || toTraditionalChinese(inst.promptZh)
    : inst.promptZh;
  const cleanEn = inst.promptEn && !HAS_CJK_RE.test(inst.promptEn) ? inst.promptEn : "";
  const enFallback = cleanEn || inst.promptEn || zh;

  if (locale === "zh-CN") {
    return bilingual && cleanEn && cleanEn !== inst.promptZh
      ? `${inst.promptZh}\n\n${cleanEn}`
      : inst.promptZh;
  }
  if (locale === "zh-TW") {
    return bilingual && cleanEn && cleanEn !== zh ? `${zh}\n\n${cleanEn}` : zh;
  }
  const primary = triPick(locale, inst.promptI18n, enFallback);
  if (
    bilingual &&
    (locale === "ja" || locale === "ko" || locale === "ms") &&
    cleanEn &&
    primary !== cleanEn
  ) {
    return `${primary}\n\n${cleanEn}`;
  }
  return primary;
}

export function localizeExplanation(
  inst: GeneratedQuestionInstance,
  locale: LocaleCode,
  bilingual = false
): string {
  const cleanEn =
    inst.explanationEn && !HAS_CJK_RE.test(inst.explanationEn)
      ? inst.explanationEn
      : SEED_CUSTOM_QUESTION_EXPL_EN[inst.templateId] ?? "";

  if (locale === "zh-CN") {
    return bilingual && cleanEn && cleanEn !== inst.explanationZh
      ? `${inst.explanationZh}\n${cleanEn}`
      : inst.explanationZh;
  }
  if (locale === "zh-TW") {
    const tw = toTraditionalChinese(inst.explanationZh);
    return bilingual && cleanEn && cleanEn !== tw ? `${tw}\n${cleanEn}` : tw;
  }
  if (HAS_CJK_RE.test(inst.explanationEn)) {
    const seededI18n = SEED_CUSTOM_QUESTION_EXPL_I18N[inst.templateId]?.[locale];
    if (seededI18n) {
      return bilingual && cleanEn && seededI18n !== cleanEn
        ? `${seededI18n}\n${cleanEn}`
        : seededI18n;
    }
    const fallback = uiPick(
      locale,
      c(
        "按标准公式分步推导即可得出结果。",
        "Apply the canonical formula step by step to derive the result.",
        "標準公式に沿って順を追って計算し、答えを導きます。",
        "표준 공식에 따라 단계별로 풀이하여 결과를 도출합니다.",
        "Gunakan formula kanonik langkah demi langkah untuk mendapatkan jawapan."
      )
    );
    return bilingual && locale !== "en" && cleanEn && fallback !== cleanEn
      ? `${fallback}\n${cleanEn}`
      : fallback;
  }
  const primary = triPick(locale, inst.explanationI18n, inst.explanationEn || inst.explanationZh);
  if (
    bilingual &&
    (locale === "ja" || locale === "ko" || locale === "ms") &&
    cleanEn &&
    primary !== cleanEn
  ) {
    return `${primary}\n${cleanEn}`;
  }
  return primary;
}

export function localizeChoice(
  ch: GeneratedChoice,
  locale: LocaleCode,
  bilingual = false
): string {
  const cleanEn = ch.textEn && !HAS_CJK_RE.test(ch.textEn) ? ch.textEn : "";
  if (locale === "zh-CN") {
    return bilingual && cleanEn && cleanEn !== ch.text
      ? `${ch.text} · ${cleanEn}`
      : ch.text;
  }
  if (locale === "zh-TW") {
    const tw = toTraditionalChinese(ch.text);
    return bilingual && cleanEn && cleanEn !== tw ? `${tw} · ${cleanEn}` : tw;
  }
  const primary = triPick(locale, ch.textI18n, cleanEn || ch.textEn || ch.text);
  if (
    bilingual &&
    (locale === "ja" || locale === "ko" || locale === "ms") &&
    cleanEn &&
    primary !== cleanEn
  ) {
    return `${primary} · ${cleanEn}`;
  }
  return primary;
}

export function localizeScaffold(
  sc: ScaffoldStep,
  locale: LocaleCode
): { prompt: string; hint: string; expected: string } {
  if (locale === "zh-CN") {
    return {
      prompt: sc.promptZh,
      hint: sc.hintZh,
      expected: sc.expectedAnswer,
    };
  }
  if (locale === "zh-TW") {
    return {
      prompt: toTraditionalChinese(sc.promptZh),
      hint: toTraditionalChinese(sc.hintZh),
      expected: toTraditionalChinese(sc.expectedAnswer),
    };
  }
  return {
    prompt: triPick(locale, sc.promptI18n, sc.promptEn || sc.promptZh),
    hint: triPick(locale, sc.hintI18n, sc.hintEn || sc.hintZh),
    expected: triPick(locale, sc.expectedAnswerI18n, sc.expectedAnswerEn || sc.expectedAnswer),
  };
}

export function localizeWidgetCaption(
  cfg: InteractiveWidgetConfig,
  locale: LocaleCode
): string {
  return triPick(locale, cfg.captionI18n, biPick(locale, cfg.captionZh, cfg.captionEn));
}

export function localizeWhyAsked(
  entry: { whyAskedZh: string; whyAskedEn: string; whyAskedI18n?: TriLocaleText },
  locale: LocaleCode
): string {
  return triPick(locale, entry.whyAskedI18n, biPick(locale, entry.whyAskedZh, entry.whyAskedEn));
}

const DANGEROUS_SVG_PAIRED_TAG_RE =
  /<\s*(script|foreignobject|iframe|object|embed|style|html|body|img|video|audio|canvas|form|input|button|textarea|link|meta|base|a|use|image|applet|frame|frameset|animate|set|animatemotion|animatetransform|mpath|feimage)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;

const DANGEROUS_SVG_SINGLE_TAG_RE =
  /<\s*\/?\s*(script|foreignobject|iframe|object|embed|style|html|body|img|video|audio|canvas|form|input|button|textarea|link|meta|base|a|use|image|applet|frame|frameset|animate|set|animatemotion|animatetransform|mpath|feimage)\b[^>]*\/?>/gi;

const EVENT_HANDLER_ATTR_RE =
  /(?:\s+|(?<=["'])|\s*\/(?=\s*on[a-z0-9_-]+\s*=))on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

const DANGEROUS_LINK_ATTR_RE =
  /(?:\s+|(?<=["'])|\s*\/(?=\s*(?:xlink:href|href|src|formaction|action)\s*=))(?:xlink:href|href|src|formaction|action)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

function decodeHtmlEntitiesForSecurityCheck(val: string): string {
  return val
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16) || 0))
    .replace(/&#([0-9]+);?/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10) || 0))
    .replace(/[\u0000-\u0020]+/g, "");
}

function sanitizeStyleValue(rawStyle: string): string {
  const decodedCompact = decodeHtmlEntitiesForSecurityCheck(rawStyle).toLowerCase();
  if (
    decodedCompact.includes("javascript:") ||
    decodedCompact.includes("vbscript:") ||
    decodedCompact.includes("data:") ||
    decodedCompact.includes("@import") ||
    decodedCompact.includes("expression(") ||
    decodedCompact.includes("-moz-binding") ||
    decodedCompact.includes("behavior:")
  ) {
    return rawStyle
      .replace(/@import[^;]*;?/gi, "")
      .replace(/expression\s*\([^)]*\)/gi, "")
      .replace(/url\s*\([^)]*\)/gi, "")
      .replace(/(?:javascript|vbscript|data)\s*:[^;)]*/gi, "")
      .replace(/&#x?[0-9a-f]+;?/gi, "");
  }
  return rawStyle;
}

/**
 * Strict defense-in-depth SVG diagram sanitizer defeating Stored XSS vectors:
 * `<script>`, `onerror=`, `onload=`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`,
 * `<use href="data:...">`, `<a xlink:href="javascript:...">`, `<style>@import...</style>`, etc.
 */
export function sanitizeSvgDiagram(svg: string): string {
  if (!svg || typeof svg !== "string") return "";
  if (!/<\s*svg\b/i.test(svg)) return "";

  let out = svg.replace(/<!--[\s\S]*?-->/g, "");

  // 1. Strip dangerous elements & inner content in a fixed-point loop
  let prev = "";
  while (prev !== out) {
    prev = out;
    out = out.replace(DANGEROUS_SVG_PAIRED_TAG_RE, "");
    out = out.replace(DANGEROUS_SVG_SINGLE_TAG_RE, "");
  }

  // 2. Strip all event handlers (onload, onerror, onclick, onmouseover, onbegin, ...) & external/URI link attributes
  prev = "";
  while (prev !== out) {
    prev = out;
    out = out.replace(EVENT_HANDLER_ATTR_RE, " ");
    out = out.replace(DANGEROUS_LINK_ATTR_RE, " ");
  }

  // 3. Sanitize inline style="..." / style='...' / unquoted style=... attributes
  out = out.replace(
    /(\bstyle\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (_m, prefix: string, dq?: string, sq?: string, uq?: string) => {
      if (dq !== undefined) return `${prefix}"${sanitizeStyleValue(dq)}"`;
      if (sq !== undefined) return `${prefix}'${sanitizeStyleValue(sq)}'`;
      return `${prefix}"${sanitizeStyleValue(uq ?? "")}"`;
    }
  );

  // 4. Block any residual javascript: / vbscript: / data: scheme inside remaining attribute values
  out = out.replace(
    /(=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))/gi,
    (attrVal) => {
      const check = decodeHtmlEntitiesForSecurityCheck(attrVal).toLowerCase();
      if (
        check.includes("javascript:") ||
        check.includes("vbscript:") ||
        check.includes("data:")
      ) {
        return '=""';
      }
      return attrVal;
    }
  );

  if (!/<\s*svg\b/i.test(out)) return "";
  return out;
}

const SVG_TOTAL_BY_LOCALE: Record<LocaleCode, string> = {
  "zh-CN": "合计 = ",
  "zh-TW": "合計 = ",
  en: "Total = ",
  ja: "合計 = ",
  ko: "합계 = ",
  ms: "Jumlah = ",
};

const SVG_UNITS_BY_LOCALE: Record<LocaleCode, string> = {
  "zh-CN": " 份)",
  "zh-TW": " 份)",
  en: " units)",
  ja: " 単位)",
  ko: " 칸)",
  ms: " unit)",
};

const SVG_TRIG_BY_LOCALE: Record<
  LocaleCode,
  { opp: string; adj: string; hyp: string }
> = {
  "zh-CN": { opp: "对边 = ", adj: "邻边 = ", hyp: "斜边 = " },
  "zh-TW": { opp: "對邊 = ", adj: "鄰邊 = ", hyp: "斜邊 = " },
  en: { opp: "opp = ", adj: "adj = ", hyp: "hyp = " },
  ja: { opp: "対辺 = ", adj: "隣辺 = ", hyp: "斜辺 = " },
  ko: { opp: "대변 = ", adj: "밑변 = ", hyp: "빗변 = " },
  ms: { opp: "bertentangan = ", adj: "bersebelahan = ", hyp: "hipotenus = " },
};

/**
 * Sanitizes and localizes SVG diagrams across all 6 locales and 9 regional conventions.
 */
export function localizeSvgDiagram(
  svgHtml: string | undefined,
  locale: LocaleCode,
  regionCode?: RegionCode
): string | undefined {
  if (!svgHtml) return undefined;
  const sanitized = sanitizeSvgDiagram(svgHtml);
  if (!sanitized) return "";

  const useVoltageV = locale !== "zh-CN" || (regionCode !== undefined && regionCode !== "CN");

  const sourceFullLabel: string = (() => {
    if (locale === "zh-CN") {
      return useVoltageV ? "V（电源）" : "U（电源）";
    }
    switch (locale) {
      case "zh-TW":
        return regionCode === "CN" ? "U (電源)" : "V (電源)";
      case "en":
        return regionCode === "CN" ? "U (Source)" : "V (Source)";
      case "ja":
        return "V（電源）";
      case "ko":
        return "V (전원)";
      case "ms":
        return "V (Sumber)";
      default:
        return "V (Source)";
    }
  })();

  const sourceParenOnly: Record<LocaleCode, string> = {
    "zh-CN": "（电源）",
    "zh-TW": "(電源)",
    en: "(Source)",
    ja: "（電源）",
    ko: "(전원)",
    ms: "(Sumber)",
  };

  let out = sanitized
    // Normalize legacy Chinese bar-model & circuit/trig snapshots first
    .replace(/总量\s*Total\s*=\s*([^（<]+)（平均分\s*(\d+)\s*份）/g, "Total = $1 ($2 units)")
    .replace(/电源电压\s*U\s*=/g, "U =")
    .replace(/对边\s*=\s*|对边\s+/g, "opp = ")
    .replace(/邻边\s*=\s*|邻边\s+/g, "adj = ")
    .replace(/斜边\s*=\s*|斜边\s+(?!c\s*=)/g, "hyp = ");

  if (locale !== "zh-CN" && locale !== "zh-TW") {
    out = out
      .replace(/占\s*(\d+\/\d+)\s*→\s*求这部分？/g, "$1 = ?")
      .replace(/上底\s*a\s*=/g, "a =")
      .replace(/下底\s*b\s*=/g, "b =")
      .replace(/底\s*b\s*=/g, "b =")
      .replace(/高\s*h\s*=/g, "h =")
      .replace(/斜边\s*c\s*=/g, "c =");
  }

  // Localize visible text nodes safely without touching SVG tag/attribute syntax
  const trig = SVG_TRIG_BY_LOCALE[locale] ?? SVG_TRIG_BY_LOCALE.en;
  const totalStr = SVG_TOTAL_BY_LOCALE[locale] ?? SVG_TOTAL_BY_LOCALE.en;
  const unitsStr = SVG_UNITS_BY_LOCALE[locale] ?? SVG_UNITS_BY_LOCALE.en;

  out = out.replace(/>([^<]+)</g, (_m, rawText: string) => {
    let txt = rawText
      .replace(/Total = /g, totalStr)
      .replace(/ units\)/g, unitsStr)
      .replace(/U\s*\(Source\)/g, sourceFullLabel)
      .replace(/opp = /g, trig.opp)
      .replace(/adj = /g, trig.adj)
      .replace(/hyp = /g, trig.hyp);

    if (txt.trim() === "Source") {
      txt = txt.replace("Source", sourceFullLabel);
    } else if (txt.includes("(Source)")) {
      txt = txt.replace(/\(Source\)/g, sourceParenOnly[locale] ?? "(Source)");
    }

    if (useVoltageV) {
      txt = txt.replace(/^(\s*)U = /g, "$1V = ");
    }

    if (locale === "zh-TW") {
      txt = toTraditionalChinese(txt);
    }

    return `>${txt}<`;
  });

  return out;
}

export function localizeUserName(
  user: { id: string; displayName: string },
  locale: LocaleCode
): string {
  const seeded = SEED_USER_I18N[user.id]?.name[locale];
  if (seeded) return seeded;
  if (locale === "zh-TW") return toTraditionalChinese(user.displayName);
  if (hasForeignScriptForLocale(user.displayName, locale)) {
    // Extract Latin part if bilingual name like "林小宇 Leo Lin", else fallback cleanly
    const latinMatch = user.displayName.match(/[A-Za-z][A-Za-z0-9\s.'-]*/);
    if (latinMatch) return latinMatch[0].trim();
    if (user.id && user.id !== "custom_creator" && !hasForeignScriptForLocale(user.id, locale)) {
      return user.id;
    }
    return uiPick(
      locale,
      c("教师", "Educator", "教員", "교사", "Guru", "教師")
    );
  }
  return user.displayName;
}

/**
 * Formats stored creator identifiers (`"tch_wang"`, `"王知行老师 Ms. Evelyn Wang"`, `"<uid>::<name>"`)
 * cleanly across all 6 locales with zero foreign-script leakage.
 */
export function formatCreatorDisplayName(
  rawCreatedBy: string,
  locale: LocaleCode
): string {
  const trimmed = (rawCreatedBy ?? "").trim();
  if (!trimmed) {
    return SEED_USER_I18N.tch_wang.name[locale];
  }
  if (
    trimmed === "tch_wang" ||
    trimmed.startsWith("tch_wang::") ||
    trimmed.includes("Evelyn Wang") ||
    trimmed.includes("王知行")
  ) {
    return SEED_USER_I18N.tch_wang.name[locale];
  }
  if (SEED_USER_I18N[trimmed]) {
    return SEED_USER_I18N[trimmed].name[locale];
  }
  if (trimmed.includes("::")) {
    const sepIdx = trimmed.indexOf("::");
    const uid = trimmed.slice(0, sepIdx).trim();
    const rawName = trimmed.slice(sepIdx + 2).trim();
    if (uid && SEED_USER_I18N[uid]) {
      return SEED_USER_I18N[uid].name[locale];
    }
    if (rawName) {
      return localizeUserName({ id: uid || "custom_creator", displayName: rawName }, locale);
    }
    if (uid) {
      return localizeUserName({ id: uid, displayName: uid }, locale);
    }
  }
  return localizeUserName({ id: "custom_creator", displayName: trimmed }, locale);
}

export function localizeUserTrack(
  user: {
    id: string;
    schoolTrack: string | null;
    regionCode: RegionCode;
    currentGrade: number | null;
  },
  locale: LocaleCode
): string {
  const seeded = SEED_USER_I18N[user.id]?.track[locale];
  if (seeded) return seeded;
  const raw = user.schoolTrack ?? "";
  if (!raw) return "";
  if (locale === "zh-CN" && !hasForeignScriptForLocale(raw, "zh-CN")) return raw;
  if (locale === "zh-TW" && !hasForeignScriptForLocale(raw, "zh-TW")) {
    return toTraditionalChinese(raw);
  }
  if (hasForeignScriptForLocale(raw, locale)) {
    const regName = getRegionDisplayName(user.regionCode, locale);
    return user.currentGrade ? `${regName} · G${user.currentGrade}` : regName;
  }
  return raw;
}

export function localizeClassroomName(
  cls: { id: string; name: string },
  locale: LocaleCode
): string {
  const seeded = SEED_CLASSROOM_I18N[cls.id]?.[locale];
  if (seeded) return seeded;
  if (
    hasForeignScriptForLocale(cls.name, locale) ||
    (locale !== "en" && /^Global STEM Cohort\b/i.test(cls.name))
  ) {
    return uiPick(
      locale,
      c(
        `全球数理融合班 (${cls.id})`,
        `Global STEM Cohort (${cls.id})`,
        `グローバル理数クラス (${cls.id})`,
        `글로벌 융합수리 학급 (${cls.id})`,
        `Kohort STEM Global (${cls.id})`,
        `全球數理融合班 (${cls.id})`
      )
    );
  }
  if (locale === "zh-TW") {
    return toTraditionalChinese(cls.name);
  }
  return cls.name;
}

export function localizeRelationship(
  studentId: string,
  rawLabel: string,
  locale: LocaleCode
): string {
  const seeded = SEED_RELATIONSHIP_I18N[studentId]?.[locale];
  if (seeded) return seeded;

  const trimmed = (rawLabel ?? "").trim();
  const genericEnMatch = trimmed.match(
    /^(?:linked\s+)?child(?:\s+sub)?[- ]account(?:\s*[·\-–(]\s*(?:grade\s*|G)?(\d+)\)?.*)?$/i
  );
  const genericGuardianMatch = trimmed.match(
    /^(?:parent[- ]created|guardian[- ]linked|监护绑定|監護綁定|绑定子账号|綁定子帳號|子账号|子帳號)(?:.*?G?(\d+))?$/i
  );

  if (genericEnMatch || genericGuardianMatch || hasForeignScriptForLocale(trimmed, locale) || !trimmed) {
    const gNum =
      genericEnMatch?.[1] ??
      genericGuardianMatch?.[1] ??
      trimmed.match(/G(\d+)/i)?.[1];
    if (gNum) {
      return uiPick(
        locale,
        c(
          `已绑定子账号 · G${gNum}`,
          `Child Account · G${gNum}`,
          `連携お子様アカウント・G${gNum}`,
          `연동 자녀 계정 · G${gNum}`,
          `Akaun Anak Terpaut · G${gNum}`,
          `已綁定子帳號 · G${gNum}`
        )
      );
    }
    return uiPick(
      locale,
      c(
        "已绑定子账号",
        "Linked Child Account",
        "連携済みお子様アカウント",
        "연동된 자녀 계정",
        "Akaun Anak Terpaut",
        "已綁定子帳號"
      )
    );
  }

  if (locale === "zh-CN") return trimmed;
  if (locale === "zh-TW") return toTraditionalChinese(trimmed);
  return trimmed;
}

export function localizeAssignmentTitle(
  asg: { id: string; title: string; tier: string },
  locale: LocaleCode
): string {
  const seeded = SEED_ASSIGNMENT_I18N[asg.id]?.[locale];
  if (seeded) return seeded;
  if (locale === "zh-CN" && !hasForeignScriptForLocale(asg.title, "zh-CN")) return asg.title;
  if (locale === "zh-TW" && !hasForeignScriptForLocale(asg.title, "zh-TW")) {
    return toTraditionalChinese(asg.title);
  }
  if (hasForeignScriptForLocale(asg.title, locale)) {
    const tierMap: Record<string, UiCopy> = {
      foundational: c(
        "靶向补基任务包",
        "[Foundational] Prerequisite Remediation Pack",
        "【基礎補強】前提単元パック",
        "[기초 보강] 선수 개념 팩",
        "[Pek Asas] Pemulihan Prasyarat"
      ),
      standard: c(
        "核心巩固任务包",
        "[Standard] Core Mastery Consolidation Pack",
        "【標準定着】コア演習パック",
        "[표준 정착] 핵심 마스터 팩",
        "[Pek Teras] Pengukuhan Penguasaan"
      ),
      challenge: c(
        "拔高拓展任务包",
        "[Challenge] Advanced Extension Pack",
        "【発展挑戦】応用チャレンジパック",
        "[심화 챌린지] 확장 탐구 팩",
        "[Pek Cabaran] Lanjutan Aras Tinggi"
      ),
    };
    return uiPick(locale, tierMap[asg.tier] ?? tierMap.standard);
  }
  return asg.title;
}

export function localizePactReward(
  pact: { id: string; rewardTitle: string },
  locale: LocaleCode
): string {
  const seeded = SEED_PACT_REWARD_I18N[pact.id]?.[locale];
  if (seeded) return seeded;
  if (locale === "zh-CN" && !hasForeignScriptForLocale(pact.rewardTitle, "zh-CN")) {
    return pact.rewardTitle;
  }
  if (locale === "zh-TW" && !hasForeignScriptForLocale(pact.rewardTitle, "zh-TW")) {
    return toTraditionalChinese(pact.rewardTitle);
  }
  if (hasForeignScriptForLocale(pact.rewardTitle, locale)) {
    return uiPick(
      locale,
      c(
        "每周微技能达标荣誉勋章 & 亲子科学探索活动",
        "Weekly Mastery Milestone Badge & Family Science Activity",
        "週間目標達成バッジ & 家族サイエンス体験",
        "주간 목표 달성 배지 & 가족 과학 체험 활동",
        "Lencana Pencapaian Mingguan & Aktiviti Sains Keluarga",
        "每週微技能達標榮譽勳章 & 親子科學探索活動"
      )
    );
  }
  return pact.rewardTitle;
}

const LEGACY_MISCONCEPTION_TAG_ALIASES: Record<string, string> = {
  misc_chem_vol_ml_not_l: "misc_chem_ml_not_liter",
  misc_bio_gross_net_swap: "misc_bio_net_minus_resp",
  misc_lit_corr_causation: "misc_lit_spurious_cause",
};

let allMisconceptionsByTagCache: Map<string, CommonMisconception> | null = null;

function getAllMisconceptionsByTag(): Map<string, CommonMisconception> {
  if (allMisconceptionsByTagCache) return allMisconceptionsByTagCache;
  const map = new Map<string, CommonMisconception>();
  for (const t of ALL_CANONICAL_TOPICS) {
    for (const m of t.microLesson.misconceptions) {
      if (!map.has(m.tag)) {
        map.set(m.tag, m);
      }
    }
  }
  allMisconceptionsByTagCache = map;
  return map;
}

export function localizeMisconceptionLabel(
  wq: { misconceptionTag: string | null; misconceptionLabel: string | null },
  topic: { microLesson: { misconceptions: CommonMisconception[] } } | undefined,
  locale: LocaleCode
): string {
  if (wq.misconceptionTag) {
    const canonicalTag =
      LEGACY_MISCONCEPTION_TAG_ALIASES[wq.misconceptionTag] ?? wq.misconceptionTag;

    // 1. Check current topic's misconceptions first
    if (topic) {
      const localMatch = topic.microLesson.misconceptions.find(
        (m) => m.tag === wq.misconceptionTag || m.tag === canonicalTag
      );
      if (localMatch) {
        return localizeText(localMatch.label, locale, false);
      }
    }

    // 2. Check global misconception catalog across all canonical topics (supports cross-topic & legacy alias tags)
    const globalMap = getAllMisconceptionsByTag();
    const globalMatch =
      globalMap.get(canonicalTag) ?? globalMap.get(wq.misconceptionTag);
    if (globalMatch) {
      return localizeText(globalMatch.label, locale, false);
    }
  }

  // 3. Fall back to localized fallbackLabel or generic localized misconception label — NEVER blindly return misconceptions[0]!
  const raw = (wq.misconceptionLabel ?? "").trim();
  const genericFallback = uiPick(
    locale,
    c(
      "概念边界待强化",
      "Conceptual boundary & prerequisite step check",
      "概念境界および前提ステップの要確認",
      "개념 경계 및 선수 단계 점검 필요",
      "Semakan sempadan konsep & langkah prasyarat",
      "概念邊界待強化"
    )
  );

  if (!raw) return genericFallback;
  if (locale === "zh-CN") {
    return hasForeignScriptForLocale(raw, "zh-CN") ? genericFallback : raw;
  }
  if (locale === "zh-TW") {
    return hasForeignScriptForLocale(raw, "zh-TW")
      ? genericFallback
      : toTraditionalChinese(raw);
  }
  if (
    hasForeignScriptForLocale(raw, locale) ||
    (locale === "ja" && HAS_CJK_RE.test(raw) && !HAS_KANA_RE.test(raw))
  ) {
    return genericFallback;
  }
  return raw;
}

export function localizeCustomEdgeReason(
  edge: { reasonZh: string; reasonEn: string },
  locale: LocaleCode
): string {
  if (locale === "zh-CN") return edge.reasonZh || edge.reasonEn;
  if (locale === "zh-TW") return toTraditionalChinese(edge.reasonZh) || edge.reasonEn;
  return edge.reasonEn || edge.reasonZh;
}

export function localizeCustomQuestionExplanation(
  cq: { id: string; explanationZh: string },
  locale: LocaleCode
): string {
  const seeded = SEED_CUSTOM_QUESTION_EXPL_I18N[cq.id]?.[locale];
  if (seeded) return seeded;
  if (locale === "zh-CN" && !hasForeignScriptForLocale(cq.explanationZh, "zh-CN")) {
    return cq.explanationZh;
  }
  if (locale === "zh-TW" && !hasForeignScriptForLocale(cq.explanationZh, "zh-TW")) {
    return toTraditionalChinese(cq.explanationZh);
  }
  if (locale === "en" && SEED_CUSTOM_QUESTION_EXPL_EN[cq.id]) {
    return SEED_CUSTOM_QUESTION_EXPL_EN[cq.id];
  }
  if (hasForeignScriptForLocale(cq.explanationZh, locale)) {
    return uiPick(
      locale,
      c(
        "按挂靠微技能标准公式分步推导即可求得解答。",
        "Apply the linked canonical formula step by step to derive the solution.",
        "紐付けられた単元の標準公式に沿って段階的に解を導きます。",
        "연결된 표준 공식에 따라 단계별로 풀이를 전개하여 답을 구합니다.",
        "Gunakan formula kanonik berkaitan langkah demi langkah untuk mendapatkan penyelesaian.",
        "按掛靠微技能標準公式分步推導即可求得解答。"
      )
    );
  }
  return cq.explanationZh;
}

export function localizeAuditPreview(
  log: { id: string; payloadPreview: string },
  locale: LocaleCode
): string {
  const seeded = SEED_AUDIT_PREVIEW_I18N[log.id]?.[locale];
  if (seeded) return seeded;
  if (locale === "en" && SEED_AUDIT_PREVIEW_EN[log.id]) {
    return SEED_AUDIT_PREVIEW_EN[log.id];
  }
  if (
    hasForeignScriptForLocale(log.payloadPreview, locale) ||
    (locale !== "en" && /^\[REDACTED_PII\]\s*Sanitized student study prompt$/i.test(log.payloadPreview))
  ) {
    return uiPick(
      locale,
      c(
        "[已脱敏 PII] 学生端安全伴学提问载荷",
        "[REDACTED_PII] Sanitized student study prompt",
        "[PIIマスク済] 匿名化された生徒の学習質問データ",
        "[PII 비식별화] 마스킹된 학생 학습 질문 데이터",
        "[PII_DITANGGALKAN] Muatan pertanyaan pembelajaran pelajar yang disanitasi",
        "[已去識別化 PII] 學生端安全伴學提問載荷"
      )
    );
  }
  if (locale === "zh-CN") {
    return log.payloadPreview;
  }
  if (locale === "zh-TW") {
    return toTraditionalChinese(log.payloadPreview);
  }
  return log.payloadPreview;
}
