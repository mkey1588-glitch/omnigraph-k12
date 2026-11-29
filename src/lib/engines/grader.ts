import type { GeneratedQuestionInstance } from "@/types/taxonomy";
import { toTraditionalChinese } from "@/lib/i18n/s2tw";

export interface RationalValue {
  num: bigint;
  den: bigint;
}

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

export function reduceRational(num: bigint, den: bigint): RationalValue | null {
  if (den === 0n) return null;
  const sign = den < 0n ? -1n : 1n;
  const sNum = num * sign;
  const sDen = den * sign;
  const g = gcdBigInt(sNum, sDen);
  return { num: sNum / g, den: sDen / g };
}

const SUPERSCRIPT_CHAR_MAP: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁺": "+",
  "⁻": "-",
};

function convertUnicodeSuperscripts(raw: string): string {
  return raw.replace(/[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (seq) => {
    let mapped = "";
    for (const ch of seq) {
      mapped += SUPERSCRIPT_CHAR_MAP[ch] ?? ch;
    }
    return `^${mapped}`;
  });
}

/**
 * Canonical Unicode & symbol normalization (superscript preservation + NFKC + math operators + KSSM kos->cos)
 */
export function normalizeAnswerText(raw: string): string {
  return convertUnicodeSuperscripts(raw)
    .replace(/℃/g, "°C")
    .replace(/\\pm\b/g, "±")
    .replace(/\\pi\b/gi, "π")
    .replace(/\\(?:times|cdot)\b/g, "*")
    .replace(/\\div\b/g, "/")
    .replace(/\\arcsin\b/gi, "asin")
    .replace(/\\arccos\b/gi, "acos")
    .replace(/\\arctan\b/gi, "atan")
    .replace(/\\(sin|cos|tan|cot|sec|csc|sqrt|abs|ln|log|exp)\b/gi, "$1")
    .normalize("NFKC")
    .trim()
    .replace(/[−–—]/g, "-")
    .replace(/[×⋅]/g, "*")
    .replace(/÷/g, "/")
    .replace(/√/g, "sqrt")
    .replace(/，/g, ",")
    .replace(/、/g, ",")
    .replace(/；/g, ";")
    .replace(/：/g, ":")
    .replace(/％/g, "%")
    .replace(/\barcsin\b/gi, "asin")
    .replace(/\barccos\b/gi, "acos")
    .replace(/\barctan\b/gi, "atan")
    .replace(/\bkos\b/gi, "cos")
    .replace(/\s+/g, " ");
}

const LEADING_VAR_ASSIGN_RE =
  /^(?:(?:原式|답|정답|식|解|ans|answer)|[a-zA-Z][a-zA-Z0-9_₀₁₂₃₄₅₆₇₈₉]{0,8}'{0,2}|[a-zA-Z]'{0,2}\s*\(\s*[-+]?(?:\d+(?:\.\d+)?|[a-zA-Z])\s*\))\s*=\s*/i;

export function stripLeadingVarAssignment(raw: string): string {
  return raw.trim().replace(LEADING_VAR_ASSIGN_RE, "").trim();
}

// ==================== PHYSICAL & MULTI-LOCALE UNIT COMPATIBILITY ====================

function normalizeUnitKey(u: string): string {
  return normalizeAnswerText(u)
    .toLowerCase()
    .replace(/ω/g, "Ω")
    .replace(/\s+/g, "");
}

const UNIT_ALIAS_GROUPS: ReadonlyArray<ReadonlyArray<string>> = [
  ["Ω", "ohm", "ohms", "欧", "欧姆", "歐", "歐姆", "オーム", "옴"],
  ["a", "amp", "amps", "ampere", "amperes", "安", "安培", "アンペア", "암페어"],
  ["ma", "milliamps", "milliampere", "毫安"],
  ["v", "volt", "volts", "伏", "伏特", "ボルト", "볼트"],
  ["w", "watt", "watts", "瓦", "瓦特", "ワット", "와트"],
  ["kw", "kilowatt", "kilowatts", "千瓦", "キロワット", "킬로와트"],
  ["n", "newton", "newtons", "牛", "牛顿", "牛頓", "ニュートン", "뉴턴"],
  ["j", "joule", "joules", "焦", "焦耳", "ジュール", "줄"],
  ["kj", "kilojoule", "kilojoules", "千焦", "キロジュール", "킬로줄"],
  ["c", "coulomb", "coulombs", "库", "库仑", "庫", "庫侖", "クーロン", "쿨롬"],
  ["kg", "kilogram", "kilograms", "千克", "公斤", "キログラム", "킬로그램"],
  ["g", "gram", "grams", "克", "グラム", "그램"],
  ["mg", "milligram", "milligrams", "毫克", "ミリグラム", "밀리그램"],
  ["m", "meter", "meters", "metre", "metres", "米", "公尺", "メートル", "미터"],
  ["cm", "centimeter", "centimeters", "centimetre", "厘米", "公分", "センチメートル", "센티미터"],
  ["mm", "millimeter", "millimeters", "millimetre", "毫米", "ミリメートル", "밀리미터"],
  ["km", "kilometer", "kilometers", "kilometre", "千米", "公里", "キロメートル", "킬로미터"],
  ["cm^2", "cm2", "sqcm", "平方厘米", "平方公分"],
  ["m^2", "m2", "sqm", "平方米", "平方公尺"],
  [
    "cm^3",
    "cm3",
    "cc",
    "ml",
    "milliliter",
    "milliliters",
    "millilitre",
    "millilitres",
    "mililiter",
    "立方厘米",
    "立方公分",
    "毫升",
    "ミリリットル",
    "밀리리터",
  ],
  ["m^3", "m3", "立方米", "立方公尺"],
  ["l", "liter", "liters", "litre", "litres", "dm^3", "dm3", "升", "公升", "リットル", "리터"],
  ["g/cm^3", "g/cm3", "g/ml", "克/立方厘米"],
  ["kg/m^3", "kg/m3", "千克/立方米"],
  ["m/s", "米/秒", "公尺/秒"],
  ["km/h", "km/hr", "km/j", "kph", "千米/时", "千米/小时", "公里/小时", "公里/小時", "km/時間", "km/시간"],
  ["m/s^2", "m/s2", "米/二次方秒"],
  ["mg/h", "mg/hr", "毫克/小时", "毫克/小時"],
  ["mol/l", "mol/dm^3", "mol/dm3"],
  ["mol", "mole", "moles", "摩尔", "摩爾", "莫耳", "モル", "몰"],
  ["s", "sec", "secs", "second", "seconds", "秒", "초", "saat"],
  ["min", "mins", "minute", "minutes", "分钟", "分鐘", "분", "minit"],
  ["h", "hr", "hrs", "hour", "hours", "小时", "小時", "時間", "시간", "jam"],
  ["yr", "yrs", "year", "years", "年", "년", "tahun"],
  ["°", "deg", "degree", "degrees", "度", "도", "darjah"],
  ["°c", "celsius", "摄氏度", "攝氏度", "섭씨", "섭씨도"],
  ["价", "價", "価", "가", "valence"],
  ["%", "percent", "peratus", "パーセント", "퍼센트"],
  ["pa", "pascal", "帕", "帕斯卡"],
  ["kpa", "千帕"],
  ["hz", "hertz", "赫兹", "赫茲"],
  ["万银元", "萬銀元"],
  ["$", "us$", "usd"],
  ["hk$", "hkd", "港元", "港币", "港幣"],
  ["nt$", "twd", "新台币", "新台幣"],
  ["s$", "sgd"],
  ["rm", "myr", "ringgit"],
  ["¥", "￥", "cny", "rmb", "元", "人民币", "人民幣"],
  ["¥", "￥", "円", "jpy"],
  ["₩", "krw", "원"],
  ["£", "gbp"],
  ["€", "eur"],
];

export function areUnitsCompatible(userUnitRaw: string, expectedUnitRaw: string): boolean {
  const uKey = normalizeUnitKey(userUnitRaw);
  const eKey = normalizeUnitKey(expectedUnitRaw);
  if (!uKey || !eKey) return false;
  if (uKey === eKey) return true;
  // Special case: uppercase "M" is accepted for molarity "mol/L"
  if (
    (userUnitRaw.trim() === "M" && (eKey === "mol/l" || eKey === "mol/dm^3")) ||
    (expectedUnitRaw.trim() === "M" && (uKey === "mol/l" || uKey === "mol/dm^3"))
  ) {
    return true;
  }
  const genericDegKeys = new Set(["°", "deg", "degree", "degrees", "度", "도", "darjah"]);
  // Allow generic degree shorthand ("°", "度", "도") or bare "C" when expected unit is Celsius ("°C"),
  // and allow generic degree shorthand ("43.5°") on directional latitude/longitude ("°N", "°S", "°E", "°W") without mixing hemispheres!
  if (
    (eKey === "°c" || eKey === "celsius" || eKey === "摄氏度" || eKey === "攝氏度") &&
    (uKey === "c" || genericDegKeys.has(uKey))
  ) {
    return true;
  }
  if (/^°[nsew]$/.test(eKey) && genericDegKeys.has(uKey)) {
    return true;
  }
  return UNIT_ALIAS_GROUPS.some((grp) => grp.includes(uKey) && grp.includes(eKey));
}

/**
 * Unambiguous multi-locale units safe to strip when `expectedUnit` is not explicitly set
 * (excludes bare single ASCII letters like `a`, `c`, `n`, `v`, `w`, `j`, `m` so `6a` NEVER collapses to `6`!).
 */
const SAFE_UNCONDITIONAL_UNIT_KEYS = new Set<string>([
  "cm^2", "cm2", "cm^3", "cm3", "m^2", "m2", "m^3", "m3",
  "kg/m^3", "kg/m3", "g/cm^3", "g/cm3", "mol/l", "mol/dm^3", "mol/dm3",
  "m/s^2", "m/s2", "m/s", "km/h", "km/hr", "km/j", "kph", "mg/h", "mg/hr",
  "km", "cm", "mm", "kg", "mg", "ml", "mol", "kj", "kw", "ma", "kpa", "hz",
  "Ω", "ohm", "ohms", "°c", "°", "deg", "degree", "degrees", "度", "도", "darjah", "摄氏度", "攝氏度",
  "摩尔", "摩爾", "莫耳", "モル", "몰",
  "毫升", "ミリリットル", "밀리리터", "升", "公升", "リットル", "리터",
  "库仑", "庫侖", "クーロン", "쿨롬", "价", "價", "価", "가", "valence",
  "sec", "secs", "second", "seconds", "秒", "초", "saat",
  "min", "mins", "minute", "minutes", "分钟", "分鐘", "분", "minit",
  "hr", "hrs", "hour", "hours", "小时", "小時", "時間", "시간", "jam",
  "year", "years", "yr", "yrs", "年", "년", "tahun",
  "元", "円", "원", "万银元", "萬銀元",
  "¥", "￥", "₩", "rm", "myr", "ringgit", "hk$", "nt$", "s$", "us$", "usd", "cny", "rmb", "jpy", "krw", "gbp", "eur", "$", "£", "€",
]);

interface UnitInspectionResult {
  strippedValue: string;
  hasConflictingUnit: boolean;
}

function inspectAndStripUnit(
  input: string,
  expectedUnit?: string,
  options?: { allowBareSecondS?: boolean; allowPercentAsUnit?: boolean }
): UnitInspectionResult {
  let s = input.trim();
  if (!s) return { strippedValue: "", hasConflictingUnit: false };

  // Preserve leading var assignment if present (e.g. "x = 12 Ω", "y_min = -3", "E_k = 50 J", "E_k = 2,700 J")
  let varPrefix = "";
  const varAssignMatch = s.match(
    /^((?:(?:原式|답|정답|식|解|ans|answer)|[a-zA-Z][a-zA-Z0-9_₀₁₂₃₄₅₆₇₈₉]{0,8}'{0,2}|[a-zA-Z]'{0,2}\s*\(\s*[-+]?(?:\d+(?:\.\d+)?|[a-zA-Z])\s*\))\s*=\s*)(.+)$/i
  );
  if (varAssignMatch && !s.includes(";")) {
    const rhsPart = varAssignMatch[2].trim();
    if (!rhsPart.includes("=") && !/,(?!\d{3}(?:[,.\s]|$|[^\d]))/.test(rhsPart)) {
      varPrefix = varAssignMatch[1];
      s = rhsPart;
    }
  }

  // Check leading currency symbol before numeric value
  const leadCurrencyMatch = s.match(
    /^(HK\$|NT\$|S\$|US\$|RM|MYR|SGD|HKD|TWD|USD|CNY|RMB|JPY|KRW|GBP|EUR|[$¥￥₩£€])\s*(?=[+-]?(?:\d|\.\d))/i
  );
  if (leadCurrencyMatch) {
    const currSym = leadCurrencyMatch[1];
    if (expectedUnit) {
      if (!areUnitsCompatible(currSym, expectedUnit)) {
        return { strippedValue: input.trim(), hasConflictingUnit: true };
      }
    }
    s = s.slice(leadCurrencyMatch[0].length).trim();
  }

  // Match numeric/rational/scientific/thousands core + trailing unit suffix (not math operators or list separators)
  const numWithSuffix = s.match(
    /^([+-]?(?:\d+\s+\d+\s*\/\s*\d+|\d{1,3}(?:,\d{3})+(?:\.\d+)?|(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+|\s*\*\s*10\s*\^\s*(?:\(\s*[+-]?\d+\s*\)|[+-]?\d+))?(?:\s*[/:]\s*(?:\d+(?:\.\d+)?|\.\d+))?))\s*([a-zA-Z°℃Ωω%μµ$¥￥₩£€\u00a2-\uffff][a-zA-Z0-9°℃Ωω%/^.\-$¥￥₩£€\u00a2-\uffff]*)$/
  );

  if (numWithSuffix) {
    const numCore = numWithSuffix[1].trim();
    const rawUnit = numWithSuffix[2].trim();

    // Ignore unordered list conjunctions like "5 or -1"
    if (!/^(?:or|and|atau|dan)\b/i.test(rawUnit) && !/[,;=]/.test(rawUnit)) {
      if (expectedUnit) {
        if (areUnitsCompatible(rawUnit, expectedUnit)) {
          return { strippedValue: `${varPrefix}${numCore}`.trim(), hasConflictingUnit: false };
        }
        return { strippedValue: input.trim(), hasConflictingUnit: true };
      }

      const uKey = normalizeUnitKey(rawUnit);
      if (uKey === "%") {
        if (options?.allowPercentAsUnit) {
          return { strippedValue: `${varPrefix}${numCore}`.trim(), hasConflictingUnit: false };
        }
        return { strippedValue: `${varPrefix}${s}`.trim(), hasConflictingUnit: false };
      }

      if (
        SAFE_UNCONDITIONAL_UNIT_KEYS.has(uKey) ||
        (options?.allowBareSecondS && uKey === "s")
      ) {
        return { strippedValue: `${varPrefix}${numCore}`.trim(), hasConflictingUnit: false };
      }
    }
  }

  // Fallback exact suffix strip if expectedUnit matches a complex multi-word unit
  if (expectedUnit) {
    const normUnit = normalizeAnswerText(expectedUnit);
    if (normUnit && s.toLowerCase().endsWith(normUnit.toLowerCase())) {
      const prefix = s.slice(0, s.length - normUnit.length).trim();
      if (prefix && /^[+-]?\d/.test(prefix)) {
        return { strippedValue: `${varPrefix}${prefix}`.trim(), hasConflictingUnit: false };
      }
    }
  }

  return { strippedValue: `${varPrefix}${s}`.trim(), hasConflictingUnit: false };
}

function stripKnownUnit(input: string, expectedUnit?: string): string {
  return inspectAndStripUnit(input, expectedUnit).strippedValue;
}

/**
 * Checks whether a raw fraction/mixed-number/ratio string like "14/24", "-6/10", "14:24", "14.0/24", or "1 2/4"
 * fails simplified-fraction form (`gcd(|p|, |q|) > 1`, decimal in fraction, colon ratio, or unreduced mixed fraction).
 */
export function isUnreducedFractionInput(raw: string): boolean {
  let s = stripLeadingVarAssignment(normalizeAnswerText(raw));
  if (!s.includes(",")) {
    s = unwrapOuterParens(s);
  }
  const signedParen = s.match(/^([+-])\s*\((.+)\)$/);
  if (signedParen) {
    const inner = unwrapOuterParens(signedParen[2]);
    if (inner.includes("/") || inner.includes(":")) {
      s = `${signedParen[1]}${inner}`.replace(
        /^([+-])\s*([+-])/,
        (_m, s1, s2) => (s1 === s2 ? "+" : "-")
      );
    }
  }
  if (s.includes(":")) return true;
  if (s.includes("/") && (s.includes(".") || /[eE]/.test(s) || /10\s*\^/.test(s))) {
    return true;
  }
  const mixed = s.match(/^([+-]?\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const p = BigInt(mixed[2]);
    const q = BigInt(mixed[3]);
    if (q <= 1n || p === 0n || p >= q) return true;
    return gcdBigInt(p, q) > 1n;
  }
  const m = s.match(/^\(?([+-]?\d+)\)?\s*\/\s*\(?([+-]?\d+)\)?$/);
  if (!m) return false;
  const p = BigInt(m[1]);
  const q = BigInt(m[2]);
  if (q === 0n) return false;
  if (q < 0n) return true;
  if (q === 1n) return true;
  return gcdBigInt(p, q) > 1n;
}

/**
 * Checks whether a ratio string like "6:8", "(6:8)", "6.0:8", or "6e0:8" is NOT simplified (`gcd(|a|, |b|) > 1`).
 */
export function isUnreducedRatioInput(raw: string): boolean {
  let s = stripLeadingVarAssignment(normalizeAnswerText(raw));
  if (!s.includes(",")) {
    s = unwrapOuterParens(s);
  }
  const signedParen = s.match(/^([+-])\s*\((.+)\)$/);
  if (signedParen) {
    const inner = unwrapOuterParens(signedParen[2]);
    if (inner.includes(":") || inner.includes("/")) {
      s = `${signedParen[1]}${inner}`.replace(
        /^([+-])\s*([+-])/,
        (_m, s1, s2) => (s1 === s2 ? "+" : "-")
      );
    }
  }
  if (s.includes(":") && (s.includes(".") || /[eE]/.test(s) || /10\s*\^/.test(s))) {
    return true;
  }
  const m = s.match(/^\(?([+-]?\d+)\)?\s*:\s*\(?([+-]?\d+)\)?$/);
  if (!m) return false;
  const a = BigInt(m[1]);
  const b = BigInt(m[2]);
  if (b <= 0n) return true;
  return gcdBigInt(a, b) > 1n;
}

function isSimplifiedCanonicalRatio(raw: string): boolean {
  const s = unwrapOuterParens(stripLeadingVarAssignment(normalizeAnswerText(raw)));
  const m = s.match(/^([+-]?\d+)\s*:\s*([+-]?\d+)$/);
  if (!m) return false;
  const a = BigInt(m[1]);
  const b = BigInt(m[2]);
  return b > 0n && gcdBigInt(a, b) === 1n;
}

function stripSafeThousandsCommas(
  raw: string,
  expectedRat: RationalValue | null,
  isMultiRootContext: boolean
): string {
  if (isMultiRootContext || !expectedRat) return raw;
  const absExpected =
    (expectedRat.num < 0n ? -expectedRat.num : expectedRat.num) / expectedRat.den;
  if (absExpected < 1000n) return raw;
  const trimmed = raw.trim();
  if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(trimmed)) {
    return trimmed.replace(/,/g, "");
  }
  return raw;
}

/**
 * Parse exact rational number from integer, decimal, scientific notation (`1.2e-3`, `1.2 * 10^-3`, `1.2*10^(-3)`),
 * percentage, fraction, mixed fraction, or ratio.
 */
export function parseRational(raw: string): RationalValue | null {
  let s = stripLeadingVarAssignment(normalizeAnswerText(raw));
  if (!s) return null;

  let isPercent = false;
  if (s.endsWith("%")) {
    isPercent = true;
    s = s.slice(0, -1).trim();
  }
  if (!s.includes(",")) {
    s = unwrapOuterParens(s);
  }
  if (!s) return null;

  // Scientific base-10 product notation e.g. "1.2 * 10^-3", "1.2 * 10^(-3)", "10^-3"
  const sciProdMatch = s.match(
    /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*\*\s*10\s*\^\s*(?:\(\s*([+-]?\d+)\s*\)|([+-]?\d+))$/
  );
  if (sciProdMatch) {
    const dec = parseDecimalToRational(
      `${sciProdMatch[1]}e${sciProdMatch[2] ?? sciProdMatch[3]}`
    );
    if (!dec) return null;
    return reduceRational(dec.num, isPercent ? dec.den * 100n : dec.den);
  }

  const tenPowMatch = s.match(
    /^([+-])?10\s*\^\s*(?:\(\s*([+-]?\d+)\s*\)|([+-]?\d+))$/
  );
  if (tenPowMatch) {
    const signPrefix = tenPowMatch[1] === "-" ? "-" : "";
    const dec = parseDecimalToRational(
      `${signPrefix}1e${tenPowMatch[2] ?? tenPowMatch[3]}`
    );
    if (!dec) return null;
    return reduceRational(dec.num, isPercent ? dec.den * 100n : dec.den);
  }

  // Constant scientific arithmetic fallback when input explicitly uses `10^` and only numbers/operators
  if (/10\s*\^/.test(s) && /^[\d.\s+\-*/^()]+$/.test(s)) {
    const val = evaluateAlgebraicExpression(s, {});
    if (val !== null && Number.isFinite(val)) {
      const dec = parseDecimalToRational(val.toPrecision(12));
      if (dec) {
        return reduceRational(dec.num, isPercent ? dec.den * 100n : dec.den);
      }
    }
  }

  // Mixed fraction e.g. "-1 2/3" or "2 1/4"
  const mixedMatch = s.match(/^([+-]?\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixedMatch) {
    const whole = BigInt(mixedMatch[1]);
    const partNum = BigInt(mixedMatch[2]);
    const partDen = BigInt(mixedMatch[3]);
    if (partDen === 0n) return null;
    const sign = whole < 0n || mixedMatch[1].startsWith("-") ? -1n : 1n;
    const absWhole = whole < 0n ? -whole : whole;
    const totalNum = sign * (absWhole * partDen + partNum);
    return reduceRational(totalNum, isPercent ? partDen * 100n : partDen);
  }

  // Simple fraction or ratio e.g. "-6/8" or "3:4"
  const fracMatch = s.match(
    /^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)\s*[/:]\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)$/
  );
  if (fracMatch) {
    const left = parseDecimalToRational(fracMatch[1]);
    const right = parseDecimalToRational(fracMatch[2]);
    if (!left || !right || right.num === 0n) return null;
    const num = left.num * right.den;
    const den = left.den * right.num * (isPercent ? 100n : 1n);
    return reduceRational(num, den);
  }

  const dec = parseDecimalToRational(s);
  if (!dec) return null;
  return reduceRational(dec.num, isPercent ? dec.den * 100n : dec.den);
}

function parseDecimalToRational(s: string): RationalValue | null {
  const m = s
    .trim()
    .match(/^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/);
  if (!m) return null;
  if (m[2] === undefined && m[4] === undefined) return null;
  const sign = m[1] === "-" ? -1n : 1n;
  const intPart = m[2] ?? "0";
  const fracPart = m[3] ?? m[4] ?? "";
  const exp = m[5] !== undefined ? Number(m[5]) : 0;
  if (!Number.isInteger(exp) || Math.abs(exp) > 1000) return null;

  const combined = BigInt(intPart + fracPart) * sign;
  const netPower = exp - fracPart.length;
  if (netPower >= 0) {
    return reduceRational(combined * 10n ** BigInt(netPower), 1n);
  }
  return reduceRational(combined, 10n ** BigInt(-netPower));
}

export function areRationalsEqual(a: RationalValue | null, b: RationalValue | null): boolean {
  if (!a || !b) return false;
  return a.num === b.num && a.den === b.den;
}

// ==================== SAFE ALGEBRAIC EXPRESSION EVALUATOR & STRUCTURAL CHECK ====================

type MathFuncName =
  | "sin"
  | "cos"
  | "tan"
  | "cot"
  | "sec"
  | "csc"
  | "asin"
  | "acos"
  | "atan"
  | "sqrt"
  | "abs"
  | "ln"
  | "log"
  | "exp";

const ORDERED_MATH_FUNCS: ReadonlyArray<MathFuncName> = [
  "sqrt",
  "asin",
  "acos",
  "atan",
  "sin",
  "cos",
  "tan",
  "cot",
  "sec",
  "csc",
  "abs",
  "log",
  "exp",
  "ln",
];

type Token =
  | { type: "num"; value: number; isConst?: boolean }
  | { type: "var"; name: string }
  | { type: "func"; name: MathFuncName }
  | { type: "op"; op: "+" | "-" | "*" | "/" | "^" }
  | { type: "lparen" }
  | { type: "rparen" };

const SHORTHAND_NO_SPACE_FUNCS = new Set<MathFuncName>([
  "sqrt",
  "sin",
  "cos",
  "tan",
  "cot",
  "sec",
  "csc",
  "ln",
  "log",
]);

function readBalancedTokenGroup(tokens: Token[], startIdx: number): number | null {
  if (tokens[startIdx]?.type !== "lparen") return null;
  let depth = 0;
  for (let idx = startIdx; idx < tokens.length; idx++) {
    if (tokens[idx].type === "lparen") depth++;
    else if (tokens[idx].type === "rparen") {
      depth--;
      if (depth === 0) return idx + 1;
    }
  }
  return null;
}

/**
 * Desugars trig/function power shorthand `sin^2(x)` / `cos^(2)(x)` / `sin^2 x` into `(sin(x))^2`
 * prior to implicit multiplication insertion.
 */
function desugarFunctionPowerTokens(rawTokens: Token[]): Token[] {
  const res: Token[] = [];
  let k = 0;
  while (k < rawTokens.length) {
    const t = rawTokens[k];
    if (
      t.type === "func" &&
      rawTokens[k + 1]?.type === "op" &&
      (rawTokens[k + 1] as { type: "op"; op: string }).op === "^"
    ) {
      let expStart = k + 2;
      let expEnd = -1;
      if (rawTokens[expStart]?.type === "lparen") {
        const grpEnd = readBalancedTokenGroup(rawTokens, expStart);
        if (grpEnd !== null) expEnd = grpEnd;
      } else if (
        rawTokens[expStart]?.type === "op" &&
        ((rawTokens[expStart] as { type: "op"; op: string }).op === "+" ||
          (rawTokens[expStart] as { type: "op"; op: string }).op === "-") &&
        rawTokens[expStart + 1]?.type === "num"
      ) {
        expEnd = expStart + 2;
      } else if (rawTokens[expStart]?.type === "num") {
        expEnd = expStart + 1;
      }

      if (expEnd > expStart && expEnd < rawTokens.length) {
        const argStart = expEnd;
        let argEnd = -1;
        if (rawTokens[argStart]?.type === "lparen") {
          const grpEnd = readBalancedTokenGroup(rawTokens, argStart);
          if (grpEnd !== null) argEnd = grpEnd;
        } else if (
          rawTokens[argStart]?.type === "var" ||
          rawTokens[argStart]?.type === "num"
        ) {
          argEnd = argStart + 1;
        }

        if (argEnd > argStart) {
          const expSlice = rawTokens.slice(expStart, expEnd);
          const argSlice = rawTokens.slice(argStart, argEnd);
          res.push(
            { type: "lparen" },
            t,
            ...argSlice,
            { type: "rparen" },
            { type: "op", op: "^" },
            ...expSlice
          );
          k = argEnd;
          continue;
        }
      }
    }
    res.push(t);
    k++;
  }
  return res;
}

function tokenizeExpression(expr: string): Token[] | null {
  const norm = stripLeadingVarAssignment(normalizeAnswerText(expr));
  if (!norm) return null;
  const rawTokens: Token[] = [];
  let i = 0;

  while (i < norm.length) {
    const ch = norm[i];
    if (ch === " ") {
      i++;
      continue;
    }

    // Parse numbers including scientific notation (e.g. 1.2e-3, 3.5E+4) BEFORE identifier splitting!
    if (/\d/.test(ch) || (ch === "." && i + 1 < norm.length && /\d/.test(norm[i + 1]))) {
      const rest = norm.slice(i);
      const sciOrNumMatch = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
      if (!sciOrNumMatch) return null;
      const numStr = sciOrNumMatch[0];
      // Reject malformed multi-dot sequences like "1.2.3"
      const afterIdx = i + numStr.length;
      if (afterIdx < norm.length && norm[afterIdx] === ".") return null;
      const num = Number(numStr);
      if (!Number.isFinite(num)) return null;
      rawTokens.push({ type: "num", value: num });
      i = afterIdx;
      continue;
    }

    if (ch === "π") {
      rawTokens.push({ type: "num", value: Math.PI, isConst: true });
      i++;
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      const notPrecededByLetter = i === 0 || !/[a-zA-Z]/.test(norm[i - 1]);
      const restLower = norm.slice(i).toLowerCase();

      if (notPrecededByLetter) {
        // Support constant `pi` when not part of a longer word
        if (restLower.startsWith("pi") && !/^[a-zA-Z]/.test(norm.slice(i + 2))) {
          rawTokens.push({ type: "num", value: Math.PI, isConst: true });
          i += 2;
          continue;
        }

        // Match unary math functions ONLY when not preceded by a letter AND followed by `(`, `^exp(`,
        // or unsigned argument (NEVER binary `+` or `-`, so `abs + 1` -> `a*b*s + 1` and `sec - 1` -> `s*e*c - 1`!)
        let matchedFunc: MathFuncName | null = null;
        for (const fn of ORDERED_MATH_FUNCS) {
          if (restLower.startsWith(fn)) {
            const afterFn = norm.slice(i + fn.length);
            const hasParenArg = /^\s*[([]/.test(afterFn);
            const hasFuncPower =
              /^\s*\^\s*(?:\([^()]+\)|[+-]?\d+(?:\.\d+)?)\s*(?:[([]|[a-zA-Z\dπ])/.test(
                afterFn
              );
            const hasSpacedUnsignedArg = /^\s+(?:\d|π|[a-zA-Z](?![a-zA-Z]))/.test(afterFn);
            const hasNoSpaceShorthandArg =
              SHORTHAND_NO_SPACE_FUNCS.has(fn) &&
              /^(?:\d|π|[a-zA-Z](?![a-zA-Z]))/.test(afterFn);

            if (
              hasParenArg ||
              hasFuncPower ||
              hasSpacedUnsignedArg ||
              hasNoSpaceShorthandArg
            ) {
              matchedFunc = fn;
              break;
            }
          }
        }
        if (matchedFunc) {
          rawTokens.push({ type: "func", name: matchedFunc });
          i += matchedFunc.length;
          continue;
        }
      } else {
        // Preceded by a letter (e.g. `xsin(x)`, `xln(x)`, `xsin^2(x)`):
        // ONLY match a function when immediately followed by `(` / `[` (or `^exp(`) with NO space,
        // so `aln + 1` still stays `a*l*n + 1`!
        let matchedGluedFunc: MathFuncName | null = null;
        for (const fn of ORDERED_MATH_FUNCS) {
          if (restLower.startsWith(fn)) {
            const afterFn = norm.slice(i + fn.length);
            const hasImmediateParenArg = /^[([]/.test(afterFn);
            const hasImmediateFuncPowerParen =
              /^\^\s*(?:\([^()]+\)|[+-]?\d+(?:\.\d+)?)\s*[([]/.test(afterFn);
            if (hasImmediateParenArg || hasImmediateFuncPowerParen) {
              matchedGluedFunc = fn;
              break;
            }
          }
        }
        if (matchedGluedFunc) {
          rawTokens.push({ type: "func", name: matchedGluedFunc });
          i += matchedGluedFunc.length;
          continue;
        }
      }

      rawTokens.push({ type: "var", name: ch.toLowerCase() });
      i++;
      continue;
    }

    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      rawTokens.push({ type: "op", op: ch });
      i++;
      continue;
    }
    if (ch === "(" || ch === "[") {
      rawTokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")" || ch === "]") {
      rawTokens.push({ type: "rparen" });
      i++;
      continue;
    }
    if (ch === "|") {
      // Absolute value bars |...| are unsupported ambiguous tokens unless paired; reject cleanly rather than misparsing
      return null;
    }
    return null;
  }

  const desugared = desugarFunctionPowerTokens(rawTokens);

  // Insert implicit multiplication: e.g. 2x -> 2*x, (x+1)(x-1) -> (x+1)*(x-1), 2cos(x) -> 2*cos(x), xy -> x*y
  const out: Token[] = [];
  for (let k = 0; k < desugared.length; k++) {
    const prev = out[out.length - 1];
    const curr = desugared[k];
    if (
      prev &&
      (prev.type === "num" || prev.type === "var" || prev.type === "rparen") &&
      (curr.type === "var" ||
        curr.type === "func" ||
        curr.type === "lparen" ||
        curr.type === "num") &&
      !(prev.type === "num" && !prev.isConst && curr.type === "num" && !curr.isConst)
    ) {
      out.push({ type: "op", op: "*" });
    }
    out.push(curr);
  }
  return out;
}

const SAMPLE_PRIMES = [
  2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47,
  53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109, 113,
] as const;

function fallbackDistinctVarValue(varName: string): number {
  const idx = Math.max(0, Math.min(25, varName.charCodeAt(0) - 97));
  const p = SAMPLE_PRIMES[idx];
  const f = Math.sqrt(p) - Math.floor(Math.sqrt(p));
  return 0.65 + idx * 0.19 + f * 0.83;
}

/**
 * Generates 16 deterministic multi-scale prime-irrational sample environments across any variables in `a`..`z`:
 * - `s = 0..4` (5 environments): strictly inside `(-1, 1)` around `(-0.83, -0.37, 0.29, 0.71)` + mixed-sign so `asin(x)`/`acos(x)` get >= 5 valid samples!
 * - `s = 5..9` (5 environments): mid-scale `(-4.1, -1.7, 1.9, 3.7)` + mixed-sign multi-variable quadrants!
 * - `s = 10..15` (6 environments): shifted positive `(6.1, 8.9, 13.7, 19.3, 27.0, 38.9)` so `sqrt(x - 5)` and `ln(x - 3)` get >= 6 valid samples!
 * - Irrational offsets prevent colliding with rational poles like `1/((x-1.7)(x+2.9))`!
 */
export function buildDynamicSampleEnvironments(
  vars: ReadonlyArray<string>
): Array<Record<string, number>> {
  const uniqueVars = [...new Set(vars.map((v) => v.toLowerCase()))].filter((v) =>
    /^[a-z]$/.test(v)
  );
  const targetVars = uniqueVars.length > 0 ? uniqueVars : ["x"];
  const envs: Array<Record<string, number>> = [];

  for (let s = 0; s < 20; s++) {
    const env: Record<string, number> = {};
    for (let varPos = 0; varPos < targetVars.length; varPos++) {
      const v = targetVars[varPos];
      const vIdx = Math.max(0, Math.min(25, v.charCodeAt(0) - 97));
      const p1 = SAMPLE_PRIMES[vIdx];
      const p2 = SAMPLE_PRIMES[(vIdx + s + 3) % SAMPLE_PRIMES.length];
      const rawIrr = Math.sqrt(p1) * (s + 1) * Math.SQRT2 + Math.sqrt(p2) * 0.73;
      const frac = rawIrr - Math.floor(rawIrr); // strictly in (0, 1)

      let val: number;
      if (s === 0) {
        val = -0.89 + 0.12 * frac; // ~ -0.83, strictly in (-1, 0)
      } else if (s === 1) {
        val = -0.44 + 0.14 * frac; // ~ -0.37, strictly in (-1, 0)
      } else if (s === 2) {
        val = 0.22 + 0.14 * frac; // ~ 0.29, strictly in (0, 1)
      } else if (s === 3) {
        val = 0.63 + 0.16 * frac; // ~ 0.71, strictly in (0, 1)
      } else if (s === 4) {
        const sign = varPos % 2 === 0 ? -1 : 1;
        val = sign * (0.14 + 0.29 * frac); // strictly in (-1, 1) with opposite multi-var signs
      } else if (s === 5) {
        val = -4.35 + 0.52 * frac; // ~ -4.1
      } else if (s === 6) {
        val = -1.96 + 0.52 * frac; // ~ -1.7
      } else if (s === 7) {
        val = 1.64 + 0.52 * frac; // ~ 1.9
      } else if (s === 8) {
        val = 3.42 + 0.56 * frac; // ~ 3.7
      } else if (s === 9) {
        const sign = varPos % 2 === 0 ? 1 : -1;
        val = sign * (1.37 + 2.29 * frac); // opposite mixed-sign multi-var quadrant
      } else if (s === 10) {
        val = 5.82 + 0.56 * frac; // ~ 6.1 (> 5)
      } else if (s === 11) {
        val = 8.58 + 0.64 * frac; // ~ 8.9 (> 8)
      } else if (s === 12) {
        val = 13.32 + 0.76 * frac; // ~ 13.7 (> 13)
      } else if (s === 13) {
        val = 18.88 + 0.84 * frac; // ~ 19.3 (> 18)
      } else if (s === 14) {
        val = 26.41 + 1.18 * frac; // ~ 27.0 (> 26)
      } else if (s === 15) {
        val = 38.19 + 1.42 * frac; // ~ 38.9 (> 38)
      } else if (s === 16) {
        val = -0.43 + 0.04 * frac; // ~ -0.41, strictly in (-0.45, -0.39) for asin(2x)
      } else if (s === 17) {
        val = -0.21 + 0.04 * frac; // ~ -0.19, strictly in (-0.25, -0.15) for asin(2x)/asin(4x)
      } else if (s === 18) {
        val = 0.21 + 0.04 * frac; // ~ 0.23, strictly in (0.19, 0.25) for asin(2x)/asin(4x)
      } else {
        val = 0.41 + 0.04 * frac; // ~ 0.43, strictly in (0.39, 0.45) for asin(2x)
      }
      env[v] = val;
    }
    envs.push(env);
  }
  return envs;
}

function applyMathFunction(fn: MathFuncName, arg: number): number | null {
  if (!Number.isFinite(arg)) return null;
  switch (fn) {
    case "sin":
      return Math.sin(arg);
    case "cos":
      return Math.cos(arg);
    case "tan":
      return Math.abs(Math.cos(arg)) < 1e-9 ? null : Math.tan(arg);
    case "cot":
      return Math.abs(Math.sin(arg)) < 1e-9 ? null : Math.cos(arg) / Math.sin(arg);
    case "sec":
      return Math.abs(Math.cos(arg)) < 1e-9 ? null : 1 / Math.cos(arg);
    case "csc":
      return Math.abs(Math.sin(arg)) < 1e-9 ? null : 1 / Math.sin(arg);
    case "asin":
      return arg < -1 || arg > 1 ? null : Math.asin(arg);
    case "acos":
      return arg < -1 || arg > 1 ? null : Math.acos(arg);
    case "atan":
      return Math.atan(arg);
    case "sqrt":
      return arg < 0 ? null : Math.sqrt(arg);
    case "abs":
      return Math.abs(arg);
    case "ln":
      return arg <= 0 ? null : Math.log(arg);
    case "log":
      return arg <= 0 ? null : Math.log10(arg);
    case "exp":
      return Math.exp(arg);
  }
}

function evaluateTokens(tokens: Token[], env: Record<string, number>): number | null {
  let pos = 0;

  function parseAddSub(): number | null {
    let left = parseMulDiv();
    if (left === null) return null;
    while (pos < tokens.length) {
      const t = tokens[pos];
      if (t.type === "op" && (t.op === "+" || t.op === "-")) {
        pos++;
        const right = parseMulDiv();
        if (right === null) return null;
        left = t.op === "+" ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseMulDiv(): number | null {
    let left = parseUnary();
    if (left === null) return null;
    while (pos < tokens.length) {
      const t = tokens[pos];
      if (t.type === "op" && (t.op === "*" || t.op === "/")) {
        pos++;
        const right = parseUnary();
        if (right === null) return null;
        if (t.op === "/" && Math.abs(right) < 1e-12) return null;
        left = t.op === "*" ? left * right : left / right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): number | null {
    const t = tokens[pos];
    if (t && t.type === "op" && (t.op === "+" || t.op === "-")) {
      pos++;
      const val = parseUnary();
      if (val === null) return null;
      return t.op === "-" ? -val : val;
    }
    return parsePower();
  }

  function parsePower(): number | null {
    const base = parsePrimary();
    if (base === null) return null;
    const t = tokens[pos];
    if (t && t.type === "op" && t.op === "^") {
      pos++;
      const exp = parseUnary();
      if (exp === null) return null;
      const res = Math.pow(base, exp);
      return Number.isFinite(res) ? res : null;
    }
    return base;
  }

  function parsePrimary(): number | null {
    const t = tokens[pos];
    if (!t) return null;
    if (t.type === "num") {
      pos++;
      return t.value;
    }
    if (t.type === "var") {
      pos++;
      const v = t.name in env ? env[t.name] : fallbackDistinctVarValue(t.name);
      return Number.isFinite(v) ? v : null;
    }
    if (t.type === "func") {
      pos++;
      let arg: number | null;
      if (tokens[pos]?.type === "lparen") {
        pos++;
        arg = parseAddSub();
        if (arg === null || tokens[pos]?.type !== "rparen") return null;
        pos++;
      } else {
        arg = parseUnary();
      }
      if (arg === null) return null;
      return applyMathFunction(t.name, arg);
    }
    if (t.type === "lparen") {
      pos++;
      const inner = parseAddSub();
      if (inner === null) return null;
      if (!tokens[pos] || tokens[pos].type !== "rparen") return null;
      pos++;
      return inner;
    }
    return null;
  }

  const res = parseAddSub();
  if (res === null || pos !== tokens.length || !Number.isFinite(res)) return null;
  return res;
}

export function canParseAlgebraicExpression(expr: string): boolean {
  const tok = tokenizeExpression(expr);
  if (!tok || tok.length === 0) return false;
  // Check syntactic balance by running parser with a safe dummy environment (ignoring domain nulls via structural check)
  let pos = 0;
  function checkAddSub(): boolean {
    if (!checkMulDiv()) return false;
    while (pos < tok!.length) {
      const t = tok![pos];
      if (t.type === "op" && (t.op === "+" || t.op === "-")) {
        pos++;
        if (!checkMulDiv()) return false;
      } else {
        break;
      }
    }
    return true;
  }
  function checkMulDiv(): boolean {
    if (!checkUnary()) return false;
    while (pos < tok!.length) {
      const t = tok![pos];
      if (t.type === "op" && (t.op === "*" || t.op === "/")) {
        pos++;
        if (!checkUnary()) return false;
      } else {
        break;
      }
    }
    return true;
  }
  function checkUnary(): boolean {
    const t = tok![pos];
    if (t && t.type === "op" && (t.op === "+" || t.op === "-")) {
      pos++;
      return checkUnary();
    }
    return checkPower();
  }
  function checkPower(): boolean {
    if (!checkPrimary()) return false;
    const t = tok![pos];
    if (t && t.type === "op" && t.op === "^") {
      pos++;
      return checkUnary();
    }
    return true;
  }
  function checkPrimary(): boolean {
    const t = tok![pos];
    if (!t) return false;
    if (t.type === "num" || t.type === "var") {
      pos++;
      return true;
    }
    if (t.type === "func") {
      pos++;
      if (tok![pos]?.type === "lparen") {
        pos++;
        if (!checkAddSub() || tok![pos]?.type !== "rparen") return false;
        pos++;
        return true;
      }
      return checkUnary();
    }
    if (t.type === "lparen") {
      pos++;
      if (!checkAddSub() || tok![pos]?.type !== "rparen") return false;
      pos++;
      return true;
    }
    return false;
  }
  return checkAddSub() && pos === tok.length;
}

export function extractExpressionVariables(expr: string): string[] {
  const tok = tokenizeExpression(expr);
  if (!tok) return [];
  return [...new Set(tok.filter((t): t is { type: "var"; name: string } => t.type === "var").map((t) => t.name))];
}

export function evaluateAlgebraicExpression(
  expr: string,
  env: Record<string, number>
): number | null {
  const tok = tokenizeExpression(expr);
  if (!tok || tok.length === 0) return null;
  return evaluateTokens(tok, env);
}

export function areAlgebraicExpressionsEquivalent(exprA: string, exprB: string): boolean {
  const tokA = tokenizeExpression(exprA);
  const tokB = tokenizeExpression(exprB);
  if (!tokA || !tokB || tokA.length === 0 || tokB.length === 0) return false;

  const vars = [
    ...new Set([
      ...tokA.filter((t): t is { type: "var"; name: string } => t.type === "var").map((t) => t.name),
      ...tokB.filter((t): t is { type: "var"; name: string } => t.type === "var").map((t) => t.name),
    ]),
  ].sort();

  const sampleEnvs = buildDynamicSampleEnvironments(vars);

  let validComparisons = 0;
  let nonPoleDomainMismatches = 0;

  const checkEnvBatch = (envs: ReadonlyArray<Record<string, number>>): boolean => {
    for (const env of envs) {
      const valA = evaluateTokens(tokA, env);
      const valB = evaluateTokens(tokB, env);

      if ((valA === null) !== (valB === null)) {
        // Distinguish open-interval domain restrictions (e.g. `sqrt(x)^2` vs `x` for x < 0)
        // from isolated poles (`(x^2 - 4)/(x - 2)` at x = 2) by checking small neighborhood perturbations.
        const envPlus: Record<string, number> = {};
        const envMinus: Record<string, number> = {};
        for (const [k, v] of Object.entries(env)) {
          envPlus[k] = v + 1.3e-4;
          envMinus[k] = v - 1.3e-4;
        }
        const pA = evaluateTokens(tokA, envPlus);
        const pB = evaluateTokens(tokB, envPlus);
        const mA = evaluateTokens(tokA, envMinus);
        const mB = evaluateTokens(tokB, envMinus);
        if ((pA === null) !== (pB === null) || (mA === null) !== (mB === null)) {
          nonPoleDomainMismatches++;
          if (nonPoleDomainMismatches >= 2) {
            return false;
          }
        }
        continue;
      }

      if (valA === null || valB === null) continue;
      validComparisons++;
      const scale = Math.max(1, Math.abs(valA), Math.abs(valB));
      if (Math.abs(valA - valB) > 1e-7 * scale) {
        return false;
      }
    }
    return true;
  };

  if (!checkEnvBatch(sampleEnvs)) {
    return false;
  }

  // Dynamic shifted-domain sampling when < 4 valid sample pairs exist (e.g. `sqrt(x - 50)`, `sqrt(x - 20)`, `ln(x - 100)`)
  if (validComparisons < 4 && vars.length > 0) {
    let cMax = 0;
    for (const t of [...tokA, ...tokB]) {
      if (t.type === "num" && !t.isConst && Number.isFinite(t.value)) {
        cMax = Math.max(cMax, Math.abs(t.value));
      }
    }
    const shiftOffsets = [2.3, 7.1, 15.7, 29.3, 61.9];
    const buildShifted = (sign: 1 | -1): Array<Record<string, number>> =>
      shiftOffsets.map((off, idx) => {
        const env: Record<string, number> = {};
        for (let vp = 0; vp < vars.length; vp++) {
          const v = vars[vp];
          const p = SAMPLE_PRIMES[(vp + idx + 5) % SAMPLE_PRIMES.length];
          const frac = Math.sqrt(p) - Math.floor(Math.sqrt(p));
          env[v] = sign * (cMax + off + vp * 1.37 + frac * 0.41);
        }
        return env;
      });

    if (!checkEnvBatch(buildShifted(1))) {
      return false;
    }
    if (validComparisons < 4 && !checkEnvBatch(buildShifted(-1))) {
      return false;
    }
  }

  return validComparisons >= 4;
}

function unwrapOuterParens(s: string): string {
  let cur = s.trim();
  while (cur.length >= 2) {
    const open = cur[0];
    const close = cur[cur.length - 1];
    if (!((open === "(" && close === ")") || (open === "[" && close === "]"))) {
      break;
    }
    let depth = 0;
    let closesBeforeEnd = false;
    for (let i = 0; i < cur.length; i++) {
      const c = cur[i];
      if (c === "(" || c === "[") depth++;
      else if (c === ")" || c === "]") depth--;
      if (depth === 0 && i < cur.length - 1) {
        closesBeforeEnd = true;
        break;
      }
    }
    if (closesBeforeEnd || depth !== 0) break;
    cur = cur.slice(1, -1).trim();
  }
  return cur;
}

function splitTopLevelAdditiveTerms(expr: string): string[] {
  const compact = expr.trim();
  const terms: string[] = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < compact.length; i++) {
    const ch = compact[i];
    if (ch === "(" || ch === "[") {
      depth++;
    } else if (ch === ")" || ch === "]") {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0 && i > start && (ch === "+" || ch === "-")) {
      // Do NOT split on unary sign after operator `^`, `*`, `/` or scientific notation `1.2e-3`
      const prevNonSpace = compact.slice(0, i).trimEnd();
      const prevChar = prevNonSpace[prevNonSpace.length - 1] ?? "";
      const isSciExponent =
        /[eE]/.test(prevChar) &&
        /(?:\d|\.\d)[eE]$/.test(prevNonSpace);
      if (!/[+\-*/^]/.test(prevChar) && !isSciExponent) {
        terms.push(compact.slice(start, i).trim());
        start = i;
      }
    }
  }
  const tail = compact.slice(start).trim();
  if (tail) terms.push(tail);
  return terms;
}

function hasUncombinedTopLevelLikeTerms(expr: string): boolean {
  const terms = splitTopLevelAdditiveTerms(expr);
  if (terms.length < 2) return false;

  const signatures = new Set<string>();
  for (const rawTerm of terms) {
    const body = rawTerm.replace(/^[+-]\s*/, "").replace(/\s+/g, "");
    if (!body) continue;

    // Reject additive "+ 0" or "- 0" terms in a multi-term sum
    if (/^0(?:\.0+)?$/.test(body)) {
      return true;
    }

    // Strip scientific notation numbers so `e` in `1.2e-3` is not treated as variable `e`
    const withoutSci = body.replace(/(?:\d+(?:\.\d*)?|\.\d+)[eE][+-]?\d+/g, "1");

    // Strip leading numeric/rational coefficient so `2sin(x) + 3sin(x)`, `2(x+1) + 3(x+1)`, or `2*3^x + 5*3^x`
    // share the same unit signature, while keeping exponential bases distinct (`2^x + 3^x`, `2^x + x`, `e^x + e*x`)!
    const hasFunc = ORDERED_MATH_FUNCS.some((fn) =>
      new RegExp(`(?:(?:^|[^a-zA-Z])${fn}(?:[^a-zA-Z]|$)|${fn}\\()`, "i").test(withoutSci)
    );
    const hasVarDenominator = /\/\s*[a-zA-Z([]/.test(withoutSci);
    const hasParens = /[()[\]]/.test(withoutSci);
    const hasVarExponent = /\^\s*(?:[+-]\s*)?[a-zA-Z([]/.test(withoutSci);

    if (hasFunc || hasVarDenominator || hasParens || hasVarExponent) {
      const unitBody = withoutSci
        .replace(
          /^(?:(?:\d+(?:\.\d+)?|\.\d+)(?![\d.]|\s*\^)(?:\s*\/\s*(?:\d+(?:\.\d+)?|\.\d+)(?![\d.]|\s*\^))?)\*?/,
          ""
        )
        .toLowerCase();
      const exactKey = `expr:${unitBody || withoutSci.toLowerCase()}`;
      if (signatures.has(exactKey)) return true;
      signatures.add(exactKey);
      continue;
    }

    const varMatches = [...withoutSci.matchAll(/([a-zA-Z])(?:\^([+-]?\d+))?/g)];
    const sig =
      varMatches.length === 0
        ? "const"
        : varMatches
            .map((m) => `${m[1].toLowerCase()}^${m[2] ?? "1"}`)
            .sort()
            .join("*");
    if (signatures.has(sig)) {
      return true;
    }
    signatures.add(sig);
  }
  return false;
}

function splitTopLevelMultiplicativeFactors(expr: string): string[] {
  let cur = unwrapOuterParens(expr.trim().replace(/^[+-]\s*/, ""));
  if (splitTopLevelAdditiveTerms(cur).length > 1) {
    return [cur];
  }

  const factors: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < cur.length; i++) {
    const ch = cur[i];
    if (ch === "(" || ch === "[") {
      if (depth === 0 && i > start) {
        const prevSlice = cur.slice(start, i).trim();
        const prevLast = prevSlice[prevSlice.length - 1] ?? "";
        const trailingFunc = ORDERED_MATH_FUNCS.find((fn) =>
          new RegExp(`${fn}$`, "i").test(prevSlice)
        );
        if (trailingFunc) {
          const beforeFunc = prevSlice
            .slice(0, prevSlice.length - trailingFunc.length)
            .trim()
            .replace(/\*$/, "")
            .trim();
          const beforeLast = beforeFunc[beforeFunc.length - 1] ?? "";
          if (beforeFunc && beforeLast !== "^" && beforeLast !== "/") {
            factors.push(beforeFunc);
            start = i - trailingFunc.length;
          }
        } else if (prevSlice && prevLast !== "^" && prevLast !== "/") {
          factors.push(prevSlice);
          start = i;
        }
      }
      depth++;
    } else if (ch === ")" || ch === "]") {
      depth = Math.max(0, depth - 1);
      if (depth === 0 && i + 1 < cur.length) {
        const rest = cur.slice(i + 1);
        const nextNonSpace = rest.trimStart()[0] ?? "";
        if (nextNonSpace && nextNonSpace !== "*" && nextNonSpace !== "/" && nextNonSpace !== "^") {
          factors.push(cur.slice(start, i + 1).trim());
          start = i + 1;
        }
      }
    } else if (depth === 0 && ch === "*") {
      const part = cur.slice(start, i).trim();
      if (part) factors.push(part);
      start = i + 1;
    }
  }
  const tail = cur.slice(start).trim();
  if (tail) factors.push(tail);
  return factors.filter(Boolean);
}

function estimatePolynomialFactorDegree(expr: string): number {
  const vars = extractExpressionVariables(expr);
  if (vars.length === 0) return 0;
  const baseEnv = buildDynamicSampleEnvironments(vars)[7] ?? { [vars[0]]: 1.9 };
  const env1: Record<string, number> = {};
  const env2: Record<string, number> = {};
  for (const v of vars) {
    const anchor = Math.abs(baseEnv[v] ?? 1.9) + 1.1;
    env1[v] = anchor * 50;
    env2[v] = anchor * 500;
  }
  const y1 = evaluateAlgebraicExpression(expr, env1);
  const y2 = evaluateAlgebraicExpression(expr, env2);
  if (y1 === null || y2 === null || Math.abs(y1) < 1e-12 || Math.abs(y2) < 1e-12) {
    return 1;
  }
  const deg = Math.round(Math.log10(Math.abs(y2 / y1)));
  return Number.isFinite(deg) ? Math.max(0, deg) : 1;
}

function analyzeFactorizationStructure(expr: string): {
  nonConstantMultiplicity: number;
  maxBaseDegree: number;
} {
  const factors = splitTopLevelMultiplicativeFactors(expr);
  let nonConstantMultiplicity = 0;
  let maxBaseDegree = 0;

  for (const rawF of factors) {
    const f = rawF.trim().replace(/^[+-]\s*/, "");
    if (!f) continue;

    // Split top-level `Base ^ k` ONLY when `f` is a single multiplicative/power term (NOT a sum like `9 - x^2`!)
    let caretIdx = -1;
    if (splitTopLevelAdditiveTerms(f).length === 1) {
      let depth = 0;
      for (let i = 0; i < f.length; i++) {
        if (f[i] === "(" || f[i] === "[") depth++;
        else if (f[i] === ")" || f[i] === "]") depth = Math.max(0, depth - 1);
        else if (depth === 0 && f[i] === "^") {
          caretIdx = i;
          break;
        }
      }
    }

    let base = f;
    let mult = 1;
    if (caretIdx > 0) {
      base = f.slice(0, caretIdx).trim();
      const expStr = unwrapOuterParens(f.slice(caretIdx + 1).trim());
      const expNum = Number(expStr);
      if (Number.isInteger(expNum) && expNum >= 1) {
        mult = expNum;
      }
    }

    const unwrappedBase = unwrapOuterParens(base);
    if (extractExpressionVariables(unwrappedBase).length === 0) continue;

    // Handle monomial like `2x` where constant coefficient is glued to `x`
    const subVars = extractExpressionVariables(unwrappedBase);
    if (
      splitTopLevelAdditiveTerms(unwrappedBase).length === 1 &&
      !/[()[\]]/.test(unwrappedBase) &&
      caretIdx === -1
    ) {
      let monoMult = 0;
      for (const m of unwrappedBase.matchAll(/([a-zA-Z])(?:\^([+-]?\d+))?/g)) {
        if (m[1].toLowerCase() === "e" && /\d[eE]$/.test(unwrappedBase.slice(0, m.index))) {
          continue;
        }
        const p = m[2] !== undefined ? Number(m[2]) : 1;
        if (p > 0) monoMult += p;
      }
      if (monoMult > 0 && subVars.length > 0) {
        nonConstantMultiplicity += monoMult;
        maxBaseDegree = Math.max(maxBaseDegree, 1);
        continue;
      }
    }

    nonConstantMultiplicity += mult;
    const baseDeg = estimatePolynomialFactorDegree(unwrappedBase);
    maxBaseDegree = Math.max(maxBaseDegree, baseDeg);
  }

  return { nonConstantMultiplicity, maxBaseDegree };
}

/**
 * Verifies that a student's algebraic expression matches the structural form of `expectedExpr`:
 * - When `expectedExpr` is expanded (no brackets), rejects unexpanded brackets.
 * - When `expectedExpr` is factored (e.g. `(x + 2)(x + 3)`), rejects unfactored or trivially wrapped polynomials (`x^2 + 5x + 6`, `1*(x^2 - 9)`, `(x^2 - 9)^1`, `-(9 - x^2)`).
 * - Rejects trivial `/1`, `*1`, `^1`, `^0`, `+ 0`, `1x`, `0x`, `xx`, `4x*x`, `+ -`, and uncombined like terms (`2sin(x) + 3sin(x)`).
 */
export function isExpandedAndSimplifiedLikeExpected(
  userExpr: string,
  expectedExpr: string
): boolean {
  const u = stripLeadingVarAssignment(normalizeAnswerText(userExpr));
  const e = stripLeadingVarAssignment(normalizeAnswerText(expectedExpr));

  // If expected has no brackets, user must expand all algebraic brackets too
  // (excluding non-nested function argument parens like `sin^2(x) + cos^2(x)` === `1`)
  const uWithoutFuncArgParens = u.replace(
    /(?:sqrt|asin|acos|atan|sin|cos|tan|cot|sec|csc|abs|log|exp|ln)(?:\s*\^\s*(?:\([^()]+\)|[+-]?\d+(?:\.\d+)?))?\s*\([^()]+\)/gi,
    "1"
  );
  if (!/[()[\]]/.test(e) && /[()[\]]/.test(uWithoutFuncArgParens)) {
    return false;
  }

  const uUnwrapped = unwrapOuterParens(u);
  const eUnwrapped = unwrapOuterParens(e);

  // Reject unsimplified artifacts: "+ -", "- -", "/1", "*1" (but allow `x * 1/2`), "1*(", "^1", "^0", "0x", "1x", "xx", "4x*x"
  if (/[+-]\s*[+-]/.test(u)) return false;
  if (/\/\s*1(?![\d.])/.test(u)) return false;
  if (/\*\s*1(?!\s*\/)(?:$|[+\-*)\]\s])/.test(u)) return false;
  if (/(?:^|[+\-*/([\s])1\s*\*\s*[a-zA-Z(]/.test(u)) return false;
  if (/\^\s*(?:\(\s*\+?1\s*\)|\+?1(?![\d./]))/.test(u)) return false;
  if (/\^\s*(?:\(\s*[+-]?0\s*\)|[+-]?0(?![\d.]))/.test(u)) return false;
  if (/(?:^|[^\d.])0\s*\*?\s*[a-zA-Z(]/.test(u)) return false;
  if (/(?:^|[+\-*/([\s])1\s*\*?\s*(?![eE][+-]?\d)[a-zA-Z]/.test(u)) return false;

  // Reject repeated adjacent variables (`xx`, `aa`) and uncombined products (`x*x`, `4x*x`, `2x*3x`),
  // while preserving glued function calls like `xsin(x)`, `ssin(s)`, `xln(x)`!
  const uWithoutFuncs = u
    .replace(
      /(?:sqrt|asin|acos|atan|sin|cos|tan|cot|sec|csc|abs|log|exp|ln)(?=\s*(?:[([]|\^))/gi,
      "#"
    )
    .replace(
      /\b(?:sqrt|asin|acos|atan|sin|cos|tan|cot|sec|csc|abs|log|exp|ln|pi)\b/gi,
      "#"
    );
  if (/([a-zA-Z])\1/i.test(uWithoutFuncs)) return false;
  if (
    /(?<![a-zA-Z])([a-zA-Z])(?:\^[+-]?\d+)?\s*\*\s*[+-]?\d*(?:\.\d+)?\s*\1(?![a-zA-Z])/i.test(
      uWithoutFuncs
    )
  ) {
    return false;
  }

  // If expected has parenthesized algebraic sum/difference (factored product `(x+2)(x+3)`, `(x+3)^2`, or vertex form `2(x-3)^2 + 5`),
  // reject answers that drop parentheses or disguise unfactored polynomials via `-(9 - x^2)`, `2*(x^2 - 9)`, or `2(x^2 - 6x + 9) + 5`!
  const expectedHasAlgFactorParens = /\([^()]*[a-zA-Z][^()]*[+-][^()]*\)/.test(e);
  if (expectedHasAlgFactorParens) {
    if (!/[()[\]]/.test(uUnwrapped)) {
      return false;
    }
    const eTopTerms = splitTopLevelAdditiveTerms(eUnwrapped);
    const uTopTerms = splitTopLevelAdditiveTerms(uUnwrapped);
    if (eTopTerms.length === 1) {
      if (uTopTerms.length > 1) {
        return false;
      }
      const eFact = analyzeFactorizationStructure(eUnwrapped);
      const uFact = analyzeFactorizationStructure(uUnwrapped);
      if (
        eFact.nonConstantMultiplicity >= 2 &&
        (uFact.nonConstantMultiplicity < eFact.nonConstantMultiplicity ||
          (eFact.maxBaseDegree > 0 && uFact.maxBaseDegree > eFact.maxBaseDegree))
      ) {
        return false;
      }
    } else {
      let eVarTermCount = 0;
      let eTotalMult = 0;
      let eMaxDeg = 0;
      for (const term of eTopTerms) {
        if (extractExpressionVariables(term).length === 0) continue;
        eVarTermCount++;
        const tf = analyzeFactorizationStructure(term);
        eTotalMult += tf.nonConstantMultiplicity;
        eMaxDeg = Math.max(eMaxDeg, tf.maxBaseDegree);
      }
      let uVarTermCount = 0;
      let uTotalMult = 0;
      let uMaxDeg = 0;
      for (const term of uTopTerms) {
        if (extractExpressionVariables(term).length === 0) continue;
        uVarTermCount++;
        const tf = analyzeFactorizationStructure(term);
        uTotalMult += tf.nonConstantMultiplicity;
        uMaxDeg = Math.max(uMaxDeg, tf.maxBaseDegree);
      }
      if (
        eTotalMult >= 2 &&
        (uVarTermCount > eVarTermCount ||
          uTotalMult < eTotalMult ||
          (eMaxDeg > 0 && uMaxDeg > eMaxDeg))
      ) {
        return false;
      }
    }
  }

  // Check uncombined like terms (and "+ 0" / "- 0") at top level
  if (hasUncombinedTopLevelLikeTerms(uUnwrapped)) {
    return false;
  }

  // Also check uncombined like terms inside any parenthesized factor (e.g. `(x + 1 + 1)(x + 3)`, `(x + 0)(x + 3)`)
  for (const parenMatch of uUnwrapped.matchAll(/\(([^()]+)\)/g)) {
    if (hasUncombinedTopLevelLikeTerms(parenMatch[1])) {
      return false;
    }
  }

  return true;
}

export interface GradeResult {
  isCorrect: boolean;
  normalizedAnswer: string;
  detectedMisconception?: string;
}

export function splitUnorderedParts(s: string): string[] {
  const rawChunks = normalizeAnswerText(s)
    .replace(/\b(?:or|and|atau|dan)\b/gi, ",")
    .replace(/または|および|또는|및|或|和|與|与/g, ",")
    .replace(/\s*と\s*/g, ",")
    .split(/[,;]/)
    .map((p) => stripLeadingVarAssignment(p))
    .filter(Boolean);

  const expanded: string[] = [];
  for (const part of rawChunks) {
    const unaryPm = part.match(/^(?:±|\+-|-\+)\s*(.+)$/);
    if (unaryPm) {
      const val = unaryPm[1].trim();
      if (val === "0") {
        expanded.push("0");
      } else if (val) {
        expanded.push(val, val.startsWith("-") ? val.slice(1).trim() : `-${val}`);
      }
      continue;
    }
    const binaryPm = part.match(/^(.+?)\s*(?:±|\+-|-\+)\s*(.+)$/);
    if (binaryPm) {
      const plusForm = part.replace(/±|\+-|-\+/, "+");
      const minusForm = part.replace(/±|\+-|-\+/, "-");
      if (canParseAlgebraicExpression(plusForm) && canParseAlgebraicExpression(minusForm)) {
        expanded.push(plusForm, minusForm);
      } else {
        expanded.push(
          `${binaryPm[1].trim()} + ${binaryPm[2].trim()}`,
          `${binaryPm[1].trim()} - ${binaryPm[2].trim()}`
        );
      }
      continue;
    }
    expanded.push(part);
  }
  return expanded;
}

export interface QuickCheckGradeOptions {
  unit?: string;
  acceptedEquivalents?: string[];
}

function isTopLevelMultiRootList(ans: string): boolean {
  const s = ans.trim();
  if (!s.includes(",")) return false;
  if (/^[(\[{]/.test(s)) return false;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth = Math.max(0, depth - 1);
    else if (ch === "," && depth === 0) return true;
  }
  return false;
}

/**
 * Flexible multi-locale grader for Micro-Lesson Quick Checks in `/explore`:
 * Handles whitespace, case, signed oxidation states (`+6` === `6`), unordered multi-roots (`-1, 5` === `x=5, x=-1`),
 * multi-locale units (`mg/h`, `g/cm³`, `m/s`, `km/h`, `km/j`, `s`, `sec`, `秒`, `초`, `saat`, `年`, `years`, `년`, `tahun`, `万银元`, `萬銀元`, `%`),
 * scientific notation (`1.2e-3` === `1.2 * 10^-3` === `0.0012`), `%` <-> decimal/fraction (`25%` === `0.25` === `1/4`), and simplified fractions/ratios.
 */
export function gradeQuickCheckAnswer(
  expectedRaw: string,
  userRaw: string,
  options?: QuickCheckGradeOptions
): boolean {
  const rawUserNorm = normalizeAnswerText(userRaw);
  if (!rawUserNorm) return false;

  const allCandidates = [expectedRaw, ...(options?.acceptedEquivalents ?? [])].filter(
    (c) => Boolean(c && c.trim())
  );
  if (allCandidates.length === 0) return false;

  const userNoVarDirect = stripLeadingVarAssignment(rawUserNorm);

  // Pass 1: Direct exact / `%`-rational / candidate-specific unit match BEFORE rejecting on `options.unit` conflict!
  // Ensures `acceptedEquivalents` with alternate units (e.g. `"1.5 million"`, `"1.5 juta"`, `"150万銀元"`, `"150만 은화"`)
  // and `%` <-> decimal/fraction (`"25%"` === `"0.25"` === `"1/4"`) pass cleanly!
  for (const cand of allCandidates) {
    const rawCandNorm = normalizeAnswerText(cand);
    const candNoVar = stripLeadingVarAssignment(rawCandNorm);
    if (!candNoVar) continue;

    if (rawCandNorm.toLowerCase() === rawUserNorm.toLowerCase()) return true;
    if (candNoVar.toLowerCase() === userNoVarDirect.toLowerCase()) return true;

    const cRatDirect = parseRational(candNoVar);
    const userThousandsClean = stripSafeThousandsCommas(
      userNoVarDirect,
      cRatDirect,
      isTopLevelMultiRootList(candNoVar)
    );
    const uRatDirect = parseRational(userThousandsClean);
    if (cRatDirect && uRatDirect && areRationalsEqual(cRatDirect, uRatDirect)) {
      // Do NOT allow `%` rational passthrough when expected has an incompatible physical unit (e.g. `70%` for `0.7 A` or `25%` for `0.25 m`)
      if (
        unwrapOuterParens(userThousandsClean).endsWith("%") &&
        !unwrapOuterParens(candNoVar).endsWith("%") &&
        Boolean(options?.unit && !areUnitsCompatible("%", options.unit))
      ) {
        continue;
      }
      if (candNoVar.includes("/") && !candNoVar.endsWith("%") && isUnreducedFractionInput(userThousandsClean)) {
        continue;
      }
      if (
        isSimplifiedCanonicalRatio(candNoVar) &&
        (!userThousandsClean.includes(":") || isUnreducedRatioInput(userThousandsClean))
      ) {
        continue;
      }
      return true;
    }
  }

  // Pass 2: Inspect and strip unit relative to `options.unit`
  const usrUnitCheck = inspectAndStripUnit(rawUserNorm, options?.unit, {
    allowBareSecondS: true,
    allowPercentAsUnit: options?.unit === "%",
  });
  if (usrUnitCheck.hasConflictingUnit) {
    return false;
  }
  const usrNormRaw = stripLeadingVarAssignment(usrUnitCheck.strippedValue);
  if (!usrNormRaw) return false;
  if (
    options?.unit &&
    !areUnitsCompatible("%", options.unit) &&
    unwrapOuterParens(usrNormRaw).endsWith("%")
  ) {
    return false;
  }

  for (const cand of allCandidates) {
    const rawCandNorm = normalizeAnswerText(cand);
    const expUnitCheck = inspectAndStripUnit(rawCandNorm, options?.unit, {
      allowBareSecondS: true,
      allowPercentAsUnit: options?.unit === "%",
    });
    if (expUnitCheck.hasConflictingUnit) continue;
    const expNorm = stripLeadingVarAssignment(expUnitCheck.strippedValue);
    if (!expNorm) continue;

    const isMulti = expNorm.includes(",") || expNorm.includes(";");
    const expRat = isMulti ? null : parseRational(expNorm);
    const usrNorm = stripSafeThousandsCommas(usrNormRaw, expRat, isMulti);

    if (expNorm.toLowerCase() === usrNorm.toLowerCase()) return true;

    // Multi-part unordered check if expected contains comma/semicolon
    if (isMulti) {
      const expParts = splitUnorderedParts(expNorm);
      const usrParts = splitUnorderedParts(usrNorm);
      if (expParts.length > 1 && expParts.length === usrParts.length) {
        const used = new Set<number>();
        let ok = true;
        for (const up of usrParts) {
          const upRat = parseRational(up);
          const idx = expParts.findIndex((ep, i) => {
            if (used.has(i)) return false;
            const epRat = parseRational(ep);
            if (upRat && epRat) return areRationalsEqual(upRat, epRat);
            return ep.toLowerCase() === up.toLowerCase();
          });
          if (idx === -1) {
            ok = false;
            break;
          }
          used.add(idx);
        }
        if (ok) return true;
      }
    }

    // Exact rational check (handles `+6` vs `6`, `2.0` vs `2`, `1.2e-3` vs `0.0012`, `1.2 * 10^-3` vs `0.0012`)
    const usrRat = parseRational(usrNorm);
    if (expRat && usrRat && areRationalsEqual(expRat, usrRat)) {
      if (expNorm.includes("/") && !expNorm.endsWith("%") && isUnreducedFractionInput(usrNorm)) {
        continue;
      }
      if (
        isSimplifiedCanonicalRatio(expNorm) &&
        (!usrNorm.includes(":") || isUnreducedRatioInput(usrNorm))
      ) {
        continue;
      }
      return true;
    }
  }

  return false;
}

function isAllowedExpressionLhsPrefix(
  rawInputNorm: string,
  expectedNorm: string,
  instance: GeneratedQuestionInstance
): boolean {
  if (!rawInputNorm.includes("=")) return true;
  const uEqParts = rawInputNorm.split("=");
  if (uEqParts.length !== 2) return false;
  const uLhs = uEqParts[0].trim();
  if (!uLhs) return false;

  if (expectedNorm.includes("=")) {
    const eLhs = expectedNorm.split("=")[0].trim();
    return uLhs.toLowerCase() === eLhs.toLowerCase();
  }

  // Reject if LHS variable appears inside the RHS expression itself (e.g. `x = 4x + 5` for `4x + 5`)
  const expVars = new Set(extractExpressionVariables(expectedNorm));
  if (/^[a-zA-Z]$/.test(uLhs) && expVars.has(uLhs.toLowerCase())) {
    return false;
  }

  // Allow standard generic expression labels (`y`, `y'`, `f(x)`, `f'(x)`, `原式`, `식`, `답`, `ans`)
  const stdFnMatch = uLhs.match(/^f'{0,2}\s*\(\s*([a-zA-Z])\s*\)$/i);
  if (stdFnMatch) {
    return expVars.size === 0 || expVars.has(stdFnMatch[1].toLowerCase());
  }
  if (/^(?:y'{0,2}|原式|식|답|정답|解|ans|answer)$/i.test(uLhs)) {
    return true;
  }

  // Validate single-letter argument inside general function LHS like `g(x)` / `h'(t)` against expression variables
  const genFnMatch = uLhs.match(/^[a-zA-Z]'{0,2}\s*\(\s*([a-zA-Z])\s*\)$/);
  if (genFnMatch && expVars.size > 0 && !expVars.has(genFnMatch[1].toLowerCase())) {
    return false;
  }

  const promptText = [
    instance.promptZh,
    instance.promptZhTw,
    instance.promptEn,
    instance.promptI18n?.ja,
    instance.promptI18n?.ko,
    instance.promptI18n?.ms,
  ]
    .filter(Boolean)
    .map((p) => normalizeAnswerText(p!))
    .join(" ");

  const compactLhs = uLhs.replace(/\s+/g, "");
  const flexEscaped = compactLhs
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\\\(/g, "\\s*\\(\\s*")
    .replace(/\\\)/g, "\\s*\\)");

  // Plain multi-letter alphabetic prose words (e.g. "simplify", "expand", "factor") are ONLY allowed
  // if they appear as an explicit `<word> =` LHS in the prompt!
  if (/^[a-zA-Z]{2,}$/.test(compactLhs)) {
    return new RegExp(`(?:^|[^a-zA-Z0-9])${flexEscaped}\\s*=`, "i").test(promptText);
  }

  // Symbolic / function / subscripted LHS (`f'(x)`, `g(x)`, `E_k`, `S_n`, `P`) — avoid `\b` after `)` before `:`/`：`!
  return new RegExp(
    `(?:^|[^a-zA-Z0-9])${flexEscaped}(?:\\s*=|$|[^a-zA-Z0-9])`,
    "i"
  ).test(promptText);
}

/**
 * Grade any student answer against a GeneratedQuestionInstance and pinpoint cognitive misconceptions!
 */
export function gradeQuestionResponse(
  instance: GeneratedQuestionInstance,
  rawUserAnswer: string
): GradeResult {
  const normalized = normalizeAnswerText(rawUserAnswer);
  if (!normalized) {
    return { isCorrect: false, normalizedAnswer: "" };
  }

  // 1. Multiple Choice: check `choice.key` across ALL choices FIRST so single-letter option text (e.g. Option A having text "D")
  //    NEVER hijacks a user selecting/typing key "D"! Fall back to choice text match only when input is not a choice key.
  if (instance.itemType === "choice" && instance.choices) {
    const upper = normalized.toUpperCase();
    const normLower = normalized.toLowerCase();
    const keyMatch = instance.choices.find((c) => c.key.toUpperCase() === upper);
    const matchedChoice =
      keyMatch ??
      instance.choices.find((c) => {
        const variants = [
          c.text,
          /[\u3400-\u9fff]/.test(c.text) ? toTraditionalChinese(c.text) : undefined,
          c.textEn,
          c.textI18n?.ja,
          c.textI18n?.ko,
          c.textI18n?.ms,
        ];
        return variants.some(
          (v) => v && normalizeAnswerText(v).toLowerCase() === normLower
        );
      });
    const expectedKeyUpper = instance.answer.trim().toUpperCase();
    const isCorrect = matchedChoice
      ? matchedChoice.key.toUpperCase() === expectedKeyUpper
      : upper === expectedKeyUpper;

    return {
      isCorrect,
      normalizedAnswer: matchedChoice?.key ?? normalized,
      detectedMisconception: isCorrect ? undefined : matchedChoice?.misconceptionTag,
    };
  }

  const candidates = [instance.answer, ...(instance.acceptedEquivalents ?? [])];

  // Check exact normalized match against `candidates` BEFORE rejecting on unit conflict
  // so explicit `acceptedEquivalents` with alternate units (e.g. `"1.5 million"`) pass!
  if (instance.itemType !== "expression") {
    const normNoVar = stripLeadingVarAssignment(normalized).toLowerCase();
    for (const cand of candidates) {
      const candNorm = normalizeAnswerText(cand);
      const candNoVar = stripLeadingVarAssignment(candNorm).toLowerCase();
      if (
        candNorm.toLowerCase() === normalized.toLowerCase() ||
        (candNoVar && candNoVar === normNoVar)
      ) {
        return { isCorrect: true, normalizedAnswer: normalized };
      }
    }
  }

  // Never strip physical units on algebraic expression items (so "6" or "6kg" NEVER matches "6a"!)
  let stripped = normalized;
  if (instance.itemType !== "expression") {
    const unitInspection = inspectAndStripUnit(normalized, instance.unit, {
      allowPercentAsUnit: instance.unit === "%",
    });
    if (unitInspection.hasConflictingUnit) {
      return {
        isCorrect: false,
        normalizedAnswer: normalized,
      };
    }
    stripped = unitInspection.strippedValue;
  }

  // Helper to check misconception lookup table on wrong numeric/expression values
  const matchMisconceptionValue = (candidate: string): string | undefined => {
    if (!instance.misconceptionsByValue) return undefined;
    const candRat = parseRational(candidate);
    for (const [wrongVal, tag] of Object.entries(instance.misconceptionsByValue)) {
      if (normalizeAnswerText(wrongVal).toLowerCase() === candidate.toLowerCase()) {
        return tag;
      }
      const wrongRat = parseRational(wrongVal);
      if (candRat && wrongRat && areRationalsEqual(candRat, wrongRat)) {
        return tag;
      }
      if (areAlgebraicExpressionsEquivalent(candidate, wrongVal)) {
        return tag;
      }
    }
    return undefined;
  };

  // 2. Unordered multi-root answers (e.g., quadratic roots "5, -1" === "-1, 5" === "x = 5, x = -1", "-4, 4" === "±4")
  if (
    instance.unorderedMulti ||
    ((instance.itemType === "numeric" || instance.itemType === "expression") &&
      isTopLevelMultiRootList(instance.answer))
  ) {
    const expectedParts = splitUnorderedParts(instance.answer).map((p) =>
      instance.itemType === "expression"
        ? stripLeadingVarAssignment(p)
        : stripLeadingVarAssignment(stripKnownUnit(p, instance.unit))
    );
    const userParts = splitUnorderedParts(normalized).map((p) => {
      const uPart = stripLeadingVarAssignment(p);
      if (instance.itemType !== "expression" && instance.unit) {
        const check = inspectAndStripUnit(uPart, instance.unit, {
          allowPercentAsUnit: instance.unit === "%",
        });
        if (check.hasConflictingUnit) return "__CONFLICTING_UNIT__";
        return stripLeadingVarAssignment(check.strippedValue);
      }
      return instance.itemType === "expression"
        ? uPart
        : stripLeadingVarAssignment(stripKnownUnit(uPart));
    });

    if (userParts.includes("__CONFLICTING_UNIT__")) {
      return { isCorrect: false, normalizedAnswer: normalized };
    }

    if (userParts.length === expectedParts.length) {
      const used = new Set<number>();
      let allMatched = true;
      for (const up of userParts) {
        const upRat = parseRational(up);
        const idx = expectedParts.findIndex((ep, i) => {
          if (used.has(i)) return false;
          const epRat = parseRational(ep);
          if (upRat && epRat) return areRationalsEqual(upRat, epRat);
          if (normalizeAnswerText(ep).toLowerCase() === up.toLowerCase()) return true;
          return areAlgebraicExpressionsEquivalent(up, ep);
        });
        if (idx === -1) {
          allMatched = false;
          break;
        }
        used.add(idx);
      }
      if (allMatched) {
        return { isCorrect: true, normalizedAnswer: userParts.join(", ") };
      }
    }

    return {
      isCorrect: false,
      normalizedAnswer: stripped,
      detectedMisconception: matchMisconceptionValue(stripped),
    };
  }

  // 3. Exact Rational / Numeric / Algebraic Expression comparison
  const rawUserClean = stripLeadingVarAssignment(stripped);
  if (
    instance.itemType !== "expression" &&
    instance.unit &&
    !areUnitsCompatible("%", instance.unit) &&
    unwrapOuterParens(rawUserClean).endsWith("%")
  ) {
    return { isCorrect: false, normalizedAnswer: normalized };
  }
  const enforceReducedFraction =
    instance.requireSimplifiedFraction ??
    (instance.itemType === "numeric" && /^\s*[+-]?\d+\s*\/\s*\d+\s*$/.test(instance.answer));

  for (const exp of candidates) {
    const rawExpNorm = normalizeAnswerText(exp);
    const expClean =
      instance.itemType === "expression"
        ? stripLeadingVarAssignment(rawExpNorm)
        : stripLeadingVarAssignment(
            inspectAndStripUnit(rawExpNorm, instance.unit, {
              allowPercentAsUnit: instance.unit === "%",
            }).strippedValue
          );

    // For algebraic expression items, enforce LHS variable sanity, equivalent evaluation, AND canonical expanded/factored structure!
    if (instance.itemType === "expression") {
      if (!isAllowedExpressionLhsPrefix(normalized, rawExpNorm, instance)) {
        continue;
      }
      if (isSimplifiedCanonicalRatio(expClean)) {
        if (isUnreducedRatioInput(rawUserClean)) {
          return {
            isCorrect: false,
            normalizedAnswer: stripped,
            detectedMisconception: "misc_unsimplified_fraction",
          };
        }
        if (!rawUserClean.includes(":")) {
          continue;
        }
        const expRat = parseRational(expClean);
        const uRat = parseRational(rawUserClean);
        if (expRat && uRat && areRationalsEqual(expRat, uRat)) {
          return { isCorrect: true, normalizedAnswer: stripped };
        }
        continue;
      }
      if (areAlgebraicExpressionsEquivalent(rawUserClean, expClean)) {
        if (instance.requireSimplifiedFraction && isUnreducedFractionInput(rawUserClean)) {
          return {
            isCorrect: false,
            normalizedAnswer: stripped,
            detectedMisconception: "misc_unsimplified_fraction",
          };
        }
        if (!isExpandedAndSimplifiedLikeExpected(rawUserClean, expClean)) {
          return {
            isCorrect: false,
            normalizedAnswer: stripped,
            detectedMisconception: "misc_unsimplified_expression",
          };
        }
        return { isCorrect: true, normalizedAnswer: stripped };
      }
      continue;
    }

    const expRat = parseRational(expClean);
    const userClean = stripSafeThousandsCommas(rawUserClean, expRat, false);
    const userRat = parseRational(userClean);

    // Enforce simplified ratio `3:4` vs `6:8` / `(6:8)` AND reject slash fraction `6/8` or `3/4` when ratio `:` is expected!
    if (isSimplifiedCanonicalRatio(expClean)) {
      if (isUnreducedRatioInput(userClean)) {
        return {
          isCorrect: false,
          normalizedAnswer: stripped,
          detectedMisconception: "misc_unsimplified_fraction",
        };
      }
      if (!userClean.includes(":")) {
        continue;
      }
    }

    if (expClean.toLowerCase() === userClean.toLowerCase()) {
      return { isCorrect: true, normalizedAnswer: stripped };
    }

    if (userRat && expRat && areRationalsEqual(userRat, expRat)) {
      if (enforceReducedFraction && isUnreducedFractionInput(userClean)) {
        return {
          isCorrect: false,
          normalizedAnswer: stripped,
          detectedMisconception: "misc_unsimplified_fraction",
        };
      }
      return { isCorrect: true, normalizedAnswer: stripped };
    }
  }

  return {
    isCorrect: false,
    normalizedAnswer: stripped,
    detectedMisconception: matchMisconceptionValue(stripped),
  };
}
