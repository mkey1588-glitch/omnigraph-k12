import type {
  GeneratedQuestionInstance,
  LocaleCode,
  RegionCode,
} from "@/types/taxonomy";
import {
  ALL_CANONICAL_TOPICS,
  ALL_REGIONAL_ALIGNMENTS,
} from "@/data/canonical-graph";
import { REGIONS_DATA } from "@/data/regions-and-subjects";
import {
  c,
  localizePrompt,
  localizeScaffold,
  localizeText,
  uiPick,
} from "@/lib/i18n";
import { getDirectPrerequisites, getTopicById } from "./dag-engine";
import {
  areAlgebraicExpressionsEquivalent,
  buildDynamicSampleEnvironments,
  canParseAlgebraicExpression,
  evaluateAlgebraicExpression,
  extractExpressionVariables,
  normalizeAnswerText,
} from "./grader";
import { koP } from "./item-generator-shared";
import { sanitizeForExternalAi } from "./privacy-shield";

export interface TutorChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface WorkingStepTransitionIssue {
  fromStepIndex: number; // 1-based
  toStepIndex: number; // 1-based
  fromStepText: string;
  toStepText: string;
  errorType:
    | "sign_or_constant"
    | "coefficient_or_distribution"
    | "extraneous_root"
    | "non_equivalent";
}

export interface WorkingStepDiagnosis {
  totalSteps: number;
  steps: string[];
  allStepsValid: boolean;
  firstBrokenTransition?: WorkingStepTransitionIssue;
  localizedSummary: string;
  englishSummary: string;
}

export interface SocraticTutorRequest {
  topicId: string;
  regionCode: RegionCode;
  locale?: LocaleCode;
  bilingual?: boolean;
  userId?: string;
  displayName?: string;
  question?: GeneratedQuestionInstance;
  studentWrongAnswer?: string;
  detectedMisconceptionTag?: string;
  checkStepsMode?: boolean;
  messages: TutorChatMessage[];
}

export interface SocraticTutorResponse {
  reply: string;
  provider: "gemini" | "openai" | "socratic_kg_engine";
  groundedStandardCode: string;
  referencedPrerequisites: string[];
  stepDiagnosis?: WorkingStepDiagnosis | null;
}

function cleanSingleWorkingLine(line: string): string {
  return line
    .trim()
    .replace(
      /^[-*]\s+(?=(?:step\b|第\s*\d|ステップ|\d+\s*단계|langkah\b|(?!\b(?:sin|cos|tan|cot|sec|csc|asin|acos|atan|sqrt|abs|log|exp|ln|kos)\b)[A-Za-z\u3040-\u9FFF\uAC00-\uD7AF]{3,}))/i,
      ""
    )
    .replace(
      /^(?:step\s*\d+|第\s*\d+\s*步|ステップ\s*\d+|\d+\s*단계|langkah\s*\d+)(?:\s*[:：.)）]\s*|\s+-\s+|\s+)/i,
      ""
    )
    .replace(/^[①②③④⑤⑥⑦⑧⑨•∴∵]\s*/, "")
    .replace(/^\d+[.)）]\s+/, "")
    .replace(/^\(\d+\)\s+(?![+*/^=]|-\s)/, "")
    .replace(
      /^(?:therefore|hence|thus|so|i\s+got|we\s+get|所以|因此|故|よって|したがって|ゆえに|따라서|그러므로|maka|jadi|oleh\s+itu)(?:\s*[,:：]\s*|\s+)(?=[+-]?(?:[a-zA-Z(π√]|\d).*?[=<>≤≥≠+\-*/^\d])/i,
      ""
    )
    .trim();
}

function hasExplicitStepArrow(raw: string): boolean {
  return /\\implies|\\Rightarrow|⟹|⇒|->|=>|→/.test(raw);
}

function hasInequalityOperator(step: string): boolean {
  return /[<>≤≥≠]|!=/.test(step);
}

function splitWorkingSteps(raw: string): string[] {
  const normalizedArrows = raw
    .replace(/\\implies|\\Rightarrow|⟹|⇒|->|=>|→/g, "\n")
    .replace(/[;；]/g, "\n");
  const rawLines = normalizedArrows
    .split(/\r?\n/)
    .map(cleanSingleWorkingLine)
    .filter(Boolean);

  // Support single-line chained expression simplifications like `(x+3)^2 = x^2 + 9 = ...`
  // ONLY when no inequality or multi-root disjunction (`x = 2 or x = -2`) is present and all parts parse as expressions
  if (
    rawLines.length === 1 &&
    !hasInequalityOperator(rawLines[0]) &&
    !/\b(?:or|and|atau|dan)\b|或|和|與|与|または|および|또는|및|と|[,]/i.test(rawLines[0])
  ) {
    const eqParts = rawLines[0]
      .split("=")
      .map((p) => p.trim())
      .filter(Boolean);
    if (
      eqParts.length >= 3 &&
      eqParts.every((p) => canParseAlgebraicExpression(p))
    ) {
      return eqParts;
    }
  }

  return rawLines;
}

function splitTopLevelDisjunctionParts(s: string): string[] {
  // Replace multi-locale disjunction keywords outside parentheses with `\0` sentinel
  let depth = 0;
  let buf = "";
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === "(" || ch === "[" || ch === "{") {
      depth++;
      buf += ch;
      i++;
      continue;
    }
    if (ch === ")" || ch === "]" || ch === "}") {
      depth = Math.max(0, depth - 1);
      buf += ch;
      i++;
      continue;
    }
    if (depth === 0) {
      const rest = s.slice(i);
      const kwMatch = rest.match(
        /^(?:(?:\bor\b|\band\b|\batau\b|\bdan\b)|または|および|또는|및|或|和|與|与|と|,)/i
      );
      if (kwMatch) {
        // Ensure Latin `or` / `atau` is at word boundary on the left too
        const prevCh = i > 0 ? s[i - 1] : " ";
        const isLatinKw = /^[a-zA-Z]/.test(kwMatch[0]);
        if (!isLatinKw || !/[a-zA-Z0-9_]/.test(prevCh)) {
          buf += "\0";
          i += kwMatch[0].length;
          continue;
        }
      }
    }
    buf += ch;
    i++;
  }
  return buf
    .split("\0")
    .map((p) => p.trim())
    .filter(Boolean);
}

function expandPlusMinusRootExprs(rhsRaw: string): string[] {
  const r = rhsRaw.trim();
  const unaryPm = r.match(/^(?:±|\+-|-\+)\s*(.+)$/);
  if (unaryPm) {
    const body = unaryPm[1].trim();
    if (body === "0") return ["0"];
    return [body, `-(${body})`];
  }
  const binaryPm = r.match(/^(.+?)\s*(?:±|\+-|-\+)\s*(.+)$/);
  if (binaryPm) {
    const a = binaryPm[1].trim();
    const b = binaryPm[2].trim();
    if (canParseAlgebraicExpression(a) && canParseAlgebraicExpression(b)) {
      return [`(${a}) + (${b})`, `(${a}) - (${b})`];
    }
    const plusReplaced = r.replace(/±|\+-|-\+/, "+");
    const minusReplaced = r.replace(/±|\+-|-\+/, "-");
    if (
      canParseAlgebraicExpression(plusReplaced) &&
      canParseAlgebraicExpression(minusReplaced)
    ) {
      return [plusReplaced, minusReplaced];
    }
  }
  return [r];
}

/**
 * Parses either a standard `LHS = RHS` equation or a multi-root solution line
 * (`x = 2 or x = -2`, `x = 2 或 x = -2`, `x = 2 または x = -2`, `x = 2 또는 x = -2`, `x = 2 atau x = -2`,
 *  `x = 2, -2`, `x = ±2`, `x = +-2`) into an equivalent polynomial-product equation `LHS = RHS`.
 */
function parseNormalizedEquationStep(
  normStep: string
): { lhs: string; rhs: string } | null {
  const disjParts = splitTopLevelDisjunctionParts(normStep);

  if (disjParts.length >= 2) {
    // Pattern 1: `x = r1 or x = r2` or `x = r1, r2` (all referencing the same single variable `v`)
    const firstEq = disjParts[0].split("=");
    if (firstEq.length === 2 && /^[a-zA-Z]$/.test(firstEq[0].trim())) {
      const v = firstEq[0].trim();
      const vLower = v.toLowerCase();
      const rootExprs: string[] = [];
      let validMultiRoot = true;

      for (let idx = 0; idx < disjParts.length; idx++) {
        const part = disjParts[idx];
        let rhsCandidate = "";
        if (part.includes("=")) {
          const pSplit = part.split("=");
          if (
            pSplit.length !== 2 ||
            pSplit[0].trim().toLowerCase() !== vLower
          ) {
            validMultiRoot = false;
            break;
          }
          rhsCandidate = pSplit[1].trim();
        } else if (idx > 0) {
          rhsCandidate = part.trim();
        } else {
          validMultiRoot = false;
          break;
        }

        const expandedRoots = expandPlusMinusRootExprs(rhsCandidate);
        for (const rExpr of expandedRoots) {
          if (!rExpr || !canParseAlgebraicExpression(rExpr)) {
            validMultiRoot = false;
            break;
          }
          const rVars = extractExpressionVariables(rExpr);
          if (rVars.some((rv) => rv !== vLower)) {
            validMultiRoot = false;
            break;
          }
          rootExprs.push(rExpr);
        }
        if (!validMultiRoot) break;
      }

      if (validMultiRoot && rootExprs.length >= 2) {
        return {
          lhs: rootExprs.map((r) => `((${v}) - (${r}))`).join(" * "),
          rhs: "0",
        };
      }
    }

    // Pattern 2: Disjunction of 1-variable equations `x - 2 = 0 or x + 2 = 0`
    const eqFactors: string[] = [];
    const seenVars = new Set<string>();
    let allEqValid = true;
    for (const part of disjParts) {
      const pSplit = part.split("=");
      if (pSplit.length !== 2) {
        allEqValid = false;
        break;
      }
      const l = pSplit[0].trim();
      const r = pSplit[1].trim();
      if (!l || !r || !canParseAlgebraicExpression(l) || !canParseAlgebraicExpression(r)) {
        allEqValid = false;
        break;
      }
      for (const v of extractExpressionVariables(l)) seenVars.add(v);
      for (const v of extractExpressionVariables(r)) seenVars.add(v);
      eqFactors.push(`((${l}) - (${r}))`);
    }
    if (allEqValid && eqFactors.length >= 2 && seenVars.size <= 1) {
      return { lhs: eqFactors.join(" * "), rhs: "0" };
    }

    return null;
  }

  const eqSplit = normStep.split("=");
  if (eqSplit.length !== 2) return null;
  const lhs = eqSplit[0].trim();
  const rhs = eqSplit[1].trim();
  if (!lhs || !rhs) return null;

  // Handle single-equation `±` / `+-` RHS like `x = ±2` or `x = +-2` or `x = 1 ± sqrt(3)` or `x = 1 +- sqrt(2)`
  if (/^[a-zA-Z]$/.test(lhs) && /(?:±|\+-|-\+)/.test(rhs)) {
    const expanded = expandPlusMinusRootExprs(rhs);
    if (
      expanded.length >= 1 &&
      expanded.every((e) => canParseAlgebraicExpression(e))
    ) {
      if (expanded.length === 1) {
        return { lhs, rhs: expanded[0] };
      }
      return {
        lhs: expanded.map((r) => `((${lhs}) - (${r}))`).join(" * "),
        rhs: "0",
      };
    }
  }

  return { lhs, rhs };
}

function shouldTreatEAsEulerConstant(
  exprTexts: string[],
  allVars: string[]
): boolean {
  if (!allVars.includes("e") || allVars.length < 2) return false;
  const stripped = exprTexts
    .join(" ")
    .replace(/(?:\d+(?:\.\d*)?|\.\d+)[eE][+-]?\d+/g, "1")
    .replace(
      /(?:sqrt|asin|acos|atan|arcsin|arccos|arctan|sin|cos|tan|cot|sec|csc|abs|log|exp|ln|kos|pi)(?=\s*(?:[([]|\^|\b))/gi,
      "#"
    );
  if (!/(?<![a-zA-Z])e\s*\^/.test(stripped)) return false;
  if (/(?<![a-zA-Z])E(?![a-zA-Z])/.test(stripped)) return false;
  const multiLetterIdents = stripped.match(/[a-zA-Z]{2,}/g) ?? [];
  if (multiLetterIdents.some((id) => /e/i.test(id))) return false;
  return true;
}

/**
 * Piecewise multi-scale 1D real root finder covering `[-100000, 100000]` + explicit numeric constant neighborhoods.
 * Accurately locates odd-multiplicity sign-change roots, even-multiplicity tangent roots (e.g. `(x - 30)^2 = 0`),
 * and radical boundary roots while using scale-aware relative tolerance so `0.000001*x^2 + 0.000005 = 0`
 * NEVER hallucinates a phantom root and vertical poles (`1/x`) are strictly rejected.
 */
function findVerifiedRealRoots(
  expr: string,
  varName: string,
  options?: {
    fixedEnv?: Record<string, number>;
    hintTexts?: string[];
    fastFiberMode?: boolean;
  }
): number[] {
  const baseEnv = options?.fixedEnv ?? {};
  const evalAt = (x: number): number | null =>
    evaluateAlgebraicExpression(expr, { ...baseEnv, [varName]: x });

  const isTrueZero = (r: number): boolean => {
    const fr = evalAt(r);
    if (fr === null || !Number.isFinite(fr)) return false;
    const h = Math.max(1e-6, 1e-6 * Math.abs(r));
    const fL = evalAt(r - h);
    const fR = evalAt(r + h);
    if (fL === null && fR === null) return false;

    const localSlope =
      fL !== null && fR !== null
        ? Math.abs(fR - fL) / (2 * h)
        : fL !== null
          ? Math.abs(fr - fL) / h
          : Math.abs((fR ?? fr) - fr) / h;
    if (!Number.isFinite(localSlope) || localSlope > 1e9 * Math.max(1, Math.abs(r))) {
      return false;
    }

    const macroStep = Math.max(0.25, 0.05 * Math.abs(r));
    const mL = evalAt(r - macroStep);
    const mR = evalAt(r + macroStep);
    const neighborMag = Math.max(
      mL !== null && Number.isFinite(mL) ? Math.abs(mL) : 0,
      mR !== null && Number.isFinite(mR) ? Math.abs(mR) : 0,
      fL !== null && Number.isFinite(fL) ? Math.abs(fL) : 0,
      fR !== null && Number.isFinite(fR) ? Math.abs(fR) : 0
    );
    if (neighborMag === 0) {
      return Math.abs(fr) <= 1e-10;
    }

    const localScale = Math.max(
      1,
      neighborMag,
      localSlope * Math.max(1, Math.abs(r)) * 1e-2
    );
    return (
      Math.abs(fr) <= 1e-8 * localScale &&
      Math.abs(fr) <= 1e-3 * neighborMag
    );
  };

  const gridSet: number[] = [];
  if (options?.fastFiberMode) {
    for (let x = -5000; x < -50; x /= 1.05) gridSet.push(x);
    for (let k = 0; k <= 1000; k++) gridSet.push((k - 500) / 10);
    for (let x = 50.5; x <= 5000; x *= 1.05) gridSet.push(x);
  } else {
    for (let x = -100000; x < -1000; x /= 1.02) gridSet.push(x);
    for (let x = -1000; x < -25; x += 1.0) gridSet.push(x);
    for (let k = 0; k <= 1000; k++) gridSet.push((k - 500) / 20);
    for (let x = 26; x <= 1000; x += 1.0) gridSet.push(x);
    for (let x = 1020; x <= 100000; x *= 1.02) gridSet.push(x);
  }

  // Extract explicit numeric constants (e.g. `x = 30`, `(x - 2500)`, `120 / 4`) and probe `[c - 1, c + 1]`
  const rawNums: number[] = [];
  for (const txt of [expr, ...(options?.hintTexts ?? [])]) {
    for (const m of txt.matchAll(/\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)) {
      const n = Number(m[0]);
      if (Number.isFinite(n) && Math.abs(n) <= 1e7 && rawNums.length < 16) {
        rawNums.push(n);
      }
    }
  }
  const probeCenters = new Set<number>();
  for (const n of rawNums) {
    probeCenters.add(n);
    probeCenters.add(-n);
  }
  for (let i = 0; i < Math.min(rawNums.length, 6); i++) {
    for (let j = 0; j < Math.min(rawNums.length, 6); j++) {
      if (i !== j && rawNums[j] !== 0) {
        const q = rawNums[i] / rawNums[j];
        if (Number.isFinite(q) && Math.abs(q) <= 1e7) {
          probeCenters.add(q);
          probeCenters.add(-q);
        }
      }
    }
  }
  const localOffsets = [-1, -0.5, -0.1, -0.01, 0, 0.01, 0.1, 0.5, 1];
  for (const c of probeCenters) {
    const scale = Math.max(1, Math.abs(c) * 1e-3);
    for (const off of localOffsets) {
      gridSet.push(c + off * scale);
    }
  }

  gridSet.sort((a, b) => a - b);
  const xs: number[] = [];
  for (const x of gridSet) {
    if (xs.length === 0 || x - xs[xs.length - 1] > 1e-7 * Math.max(1, Math.abs(x))) {
      xs.push(x);
    } else if (probeCenters.has(x) && !probeCenters.has(xs[xs.length - 1])) {
      xs[xs.length - 1] = x;
    }
  }

  const nPts = xs.length;
  const ys: Array<number | null> = new Array(nPts);
  for (let k = 0; k < nPts; k++) {
    ys[k] = evalAt(xs[k]);
  }

  const rawCandidates: number[] = [];

  for (let k = 0; k < nPts; k++) {
    const yk = ys[k];
    if (yk !== null && Math.abs(yk) <= 1e-10 * Math.max(1, Math.abs(xs[k])) && isTrueZero(xs[k])) {
      rawCandidates.push(xs[k]);
    }
    if (k + 1 < nPts) {
      const yNext = ys[k + 1];
      if (yk !== null && yNext !== null && yk * yNext < 0) {
        let lo = xs[k];
        let hi = xs[k + 1];
        let fLo = yk;
        let poleHit = false;
        for (let it = 0; it < 56; it++) {
          const mid = 0.5 * (lo + hi);
          const fMid = evalAt(mid);
          if (fMid === null) {
            poleHit = true;
            break;
          }
          if (Math.abs(fMid) === 0) {
            lo = mid;
            hi = mid;
            break;
          }
          if (fLo * fMid <= 0) {
            hi = mid;
          } else {
            lo = mid;
            fLo = fMid;
          }
        }
        if (!poleHit) {
          const root = 0.5 * (lo + hi);
          if (isTrueZero(root)) {
            rawCandidates.push(root);
          }
        }
      } else if ((yk === null) !== (yNext === null)) {
        // Check for genuine one-sided radical domain-boundary root (e.g. `sqrt(x - pi) = 0`),
        // NOT an isolated point hole like `(x - 2)^2 / (x - 2)` where both sides around `nullX` are defined!
        let nullX = yk === null ? xs[k] : xs[k + 1];
        let validX = yk === null ? xs[k + 1] : xs[k];
        const dirFromValidToNull = Math.sign(nullX - validX);
        const farNullProbe = evalAt(nullX + dirFromValidToNull * Math.max(1e-3, 1e-3 * Math.abs(nullX)));
        const fStart = Math.abs((yk === null ? yNext : yk) ?? Infinity);
        let fValid = fStart;
        if (farNullProbe === null && fStart > 1e-12 && fStart < 10) {
          for (let it = 0; it < 56; it++) {
            const mid = 0.5 * (nullX + validX);
            const fMid = evalAt(mid);
            if (fMid === null) {
              nullX = mid;
            } else {
              validX = mid;
              fValid = Math.abs(fMid);
            }
          }
          if (fValid <= fStart && fValid <= 1e-6 && isTrueZero(validX)) {
            rawCandidates.push(validX);
          }
        }
      }
    }
    if (k > 0 && k + 1 < nPts) {
      const yPrev = ys[k - 1];
      const yCurr = ys[k];
      const yNext = ys[k + 1];
      // Do NOT run golden-section when xs[k] already hit an exact root (|yCurr| <= 1e-12) so exact `c` is never overwritten by `c - 7.1e-15`!
      if (yPrev !== null && yCurr !== null && yNext !== null && Math.abs(yCurr) > 1e-12) {
        const a0 = Math.abs(yPrev);
        const a1 = Math.abs(yCurr);
        const a2 = Math.abs(yNext);
        if (a1 <= a0 && a1 <= a2 && (a1 < a0 || a1 < a2)) {
          // Golden-section search for even-multiplicity tangent roots like (x - 30)^2 = 0
          const phi = (Math.sqrt(5) - 1) / 2;
          let a = xs[k - 1];
          let b = xs[k + 1];
          let cPt = b - phi * (b - a);
          let dPt = a + phi * (b - a);
          let fc = Math.abs(evalAt(cPt) ?? Infinity);
          let fd = Math.abs(evalAt(dPt) ?? Infinity);
          for (let it = 0; it < 56; it++) {
            if (fc < fd) {
              b = dPt;
              dPt = cPt;
              fd = fc;
              cPt = b - phi * (b - a);
              fc = Math.abs(evalAt(cPt) ?? Infinity);
            } else {
              a = cPt;
              cPt = dPt;
              fc = fd;
              dPt = a + phi * (b - a);
              fd = Math.abs(evalAt(dPt) ?? Infinity);
            }
          }
          const minX = 0.5 * (a + b);
          if (isTrueZero(minX)) {
            rawCandidates.push(minX);
          }
        }
      }
    }
  }

  rawCandidates.sort((a, b) => a - b);
  const deduped: number[] = [];
  for (const r of rawCandidates) {
    if (
      deduped.length === 0 ||
      Math.abs(r - deduped[deduped.length - 1]) >
        1e-3 * Math.max(1, Math.abs(r))
    ) {
      deduped.push(r);
    } else {
      const prev = deduped[deduped.length - 1];
      const fPrev = Math.abs(evalAt(prev) ?? Infinity);
      const fCurr = Math.abs(evalAt(r) ?? Infinity);
      if (fCurr < fPrev) {
        deduped[deduped.length - 1] = r;
      }
    }
  }
  return deduped;
}

function areRootArraysBijective(
  rootsA: number[],
  rootsB: number[],
  resA: string,
  resB: string,
  varName: string,
  fixedEnv: Record<string, number>
): boolean {
  if (rootsA.length !== rootsB.length) return false;
  return rootsA.every((rA, idx) => {
    const rB = rootsB[idx];
    const scale = Math.max(1, Math.abs(rA), Math.abs(rB));
    if (Math.abs(rA - rB) >= 1e-3 * scale) return false;
    // Ensure neither rA nor rB is a pole or domain violation of the other equation
    const aAtRb = evaluateAlgebraicExpression(resA, { ...fixedEnv, [varName]: rB });
    const bAtRa = evaluateAlgebraicExpression(resB, { ...fixedEnv, [varName]: rA });
    if (aAtRb !== null && bAtRa !== null) return true;
    // When |rA - rB| < 1e-6 * scale, tolerate 1-ULP radical boundary `sqrt(-1e-15)` null on cross-evaluation
    // by verifying each side at its own root while rejecting vertical/0-over-0 poles (`±2e-13 * scale` < `1e-12` div-zero radius)!
    if (Math.abs(rA - rB) < 1e-6 * scale) {
      const aAtRa = evaluateAlgebraicExpression(resA, { ...fixedEnv, [varName]: rA });
      const bAtRb = evaluateAlgebraicExpression(resB, { ...fixedEnv, [varName]: rB });
      if (aAtRa === null || bAtRb === null) return false;
      const eps = 2e-13 * scale;
      const aNoPole =
        aAtRb !== null ||
        evaluateAlgebraicExpression(resA, { ...fixedEnv, [varName]: rB + eps }) !== null ||
        evaluateAlgebraicExpression(resA, { ...fixedEnv, [varName]: rB - eps }) !== null;
      const bNoPole =
        bAtRa !== null ||
        evaluateAlgebraicExpression(resB, { ...fixedEnv, [varName]: rA + eps }) !== null ||
        evaluateAlgebraicExpression(resB, { ...fixedEnv, [varName]: rA - eps }) !== null;
      return aNoPole && bNoPole;
    }
    return false;
  });
}

function isRootSubset(sub: number[], sup: number[]): boolean {
  if (sub.length === 0) return true;
  if (sub.length > sup.length) return false;
  return sub.every((rSub) =>
    sup.some((rSup) => Math.abs(rSub - rSup) < 1e-3 * Math.max(1, Math.abs(rSub)))
  );
}

function extractExplicitVariableDenominators(exprs: string[]): string[] {
  const denoms: string[] = [];
  for (const raw of exprs) {
    const s = normalizeAnswerText(raw);
    for (let i = 0; i < s.length; i++) {
      if (s[i] !== "/") continue;
      let j = i + 1;
      while (j < s.length && s[j] === " ") j++;
      if (j < s.length && (s[j] === "+" || s[j] === "-")) {
        j++;
        while (j < s.length && s[j] === " ") j++;
      }
      if (j >= s.length) continue;

      let end = j;
      if (s[j] === "(" || s[j] === "[") {
        let depth = 0;
        while (end < s.length) {
          if (s[end] === "(" || s[end] === "[") depth++;
          else if (s[end] === ")" || s[end] === "]") {
            depth--;
            if (depth === 0) {
              end++;
              break;
            }
          }
          end++;
        }
      } else {
        while (end < s.length && /[a-zA-Z0-9_.π]/.test(s[end])) end++;
        if (end < s.length && (s[end] === "(" || s[end] === "[")) {
          let depth = 0;
          while (end < s.length) {
            if (s[end] === "(" || s[end] === "[") depth++;
            else if (s[end] === ")" || s[end] === "]") {
              depth--;
              if (depth === 0) {
                end++;
                break;
              }
            }
            end++;
          }
        }
      }
      // Include trailing exponent `^...` on denominator factor (e.g. `1/x^2` or `1/(x+1)^2`)
      let afterBase = end;
      while (afterBase < s.length && s[afterBase] === " ") afterBase++;
      if (afterBase < s.length && s[afterBase] === "^") {
        let expPos = afterBase + 1;
        while (expPos < s.length && s[expPos] === " ") expPos++;
        if (expPos < s.length && (s[expPos] === "(" || s[expPos] === "[")) {
          let depth = 0;
          while (expPos < s.length) {
            if (s[expPos] === "(" || s[expPos] === "[") depth++;
            else if (s[expPos] === ")" || s[expPos] === "]") {
              depth--;
              if (depth === 0) {
                expPos++;
                break;
              }
            }
            expPos++;
          }
          end = expPos;
        } else {
          if (expPos < s.length && (s[expPos] === "+" || s[expPos] === "-")) expPos++;
          while (expPos < s.length && /[a-zA-Z0-9_.]/.test(s[expPos])) expPos++;
          end = expPos;
        }
      }

      const cand = s.slice(j, end).trim();
      if (
        cand &&
        extractExpressionVariables(cand).length > 0 &&
        canParseAlgebraicExpression(cand)
      ) {
        denoms.push(cand);
      }
    }
  }
  return denoms;
}

function extractMaxNumericConstant(texts: string[]): number {
  let cMax = 0;
  for (const txt of texts) {
    for (const m of txt.matchAll(/\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)) {
      const n = Number(m[0]);
      if (Number.isFinite(n) && Math.abs(n) <= 1e6) {
        cMax = Math.max(cMax, Math.abs(n));
      }
    }
  }
  return cMax;
}

function buildShiftedTutorEnvs(
  vars: string[],
  cMax: number,
  fixedEnv: Record<string, number>
): Array<Record<string, number>> {
  if (vars.length === 0) return [];
  const baseShift = Math.max(cMax, 10);
  const offsets = [9.37, 23.71, 51.29];
  const out: Array<Record<string, number>> = [];
  for (let idx = 0; idx < offsets.length; idx++) {
    const off = offsets[idx];
    const posEnv: Record<string, number> = { ...fixedEnv };
    const negEnv: Record<string, number> = { ...fixedEnv };
    for (let vp = 0; vp < vars.length; vp++) {
      const v = vars[vp];
      const jitter = vp * 1.41 + idx * 0.29;
      posEnv[v] = baseShift + off + jitter;
      negEnv[v] = -(baseShift + off + jitter);
    }
    out.push(posEnv, negEnv);
    if (vars.length >= 2) {
      const mix1: Record<string, number> = { ...fixedEnv };
      const mix2: Record<string, number> = { ...fixedEnv };
      for (let vp = 0; vp < vars.length; vp++) {
        const v = vars[vp];
        const mag = baseShift + off + vp * 1.41;
        mix1[v] = vp % 2 === 0 ? mag : -mag;
        mix2[v] = vp % 2 === 0 ? -mag : mag;
      }
      out.push(mix1, mix2);
    }
  }
  return out;
}

function checkEquationTransition(
  lhsA: string,
  rhsA: string,
  lhsB: string,
  rhsB: string
): { valid: boolean; errorType?: WorkingStepTransitionIssue["errorType"] } {
  // Reject unparseable expressions immediately (never skip!)
  if (
    !canParseAlgebraicExpression(lhsA) ||
    !canParseAlgebraicExpression(rhsA) ||
    !canParseAlgebraicExpression(lhsB) ||
    !canParseAlgebraicExpression(rhsB)
  ) {
    return { valid: false, errorType: "non_equivalent" };
  }

  const resA = `(${lhsA}) - (${rhsA})`;
  const resB = `(${lhsB}) - (${rhsB})`;

  const rawVars = [
    ...new Set([
      ...extractExpressionVariables(lhsA),
      ...extractExpressionVariables(rhsA),
      ...extractExpressionVariables(lhsB),
      ...extractExpressionVariables(rhsB),
    ]),
  ].sort();

  const eulerE = shouldTreatEAsEulerConstant([lhsA, rhsA, lhsB, rhsB], rawVars);
  const effectiveVars = eulerE ? rawVars.filter((v) => v !== "e") : rawVars;
  const fixedEulerEnv: Record<string, number> = eulerE ? { e: Math.E } : {};

  const hintTexts = [lhsA, rhsA, lhsB, rhsB];
  const cMax = extractMaxNumericConstant(hintTexts);
  const baseSampleEnvs = buildDynamicSampleEnvironments(effectiveVars).map((env) => ({
    ...env,
    ...fixedEulerEnv,
  }));
  const shiftedEnvs =
    effectiveVars.length >= 1
      ? buildShiftedTutorEnvs(effectiveVars, cMax, fixedEulerEnv)
      : [];
  const sampleEnvs = [...baseSampleEnvs, ...shiftedEnvs];

  const ratios: number[] = [];
  const diffs: number[] = [];
  const validBothEnvs: Array<Record<string, number>> = [];
  let validPairs = 0;
  let validCountA = 0;
  let validCountB = 0;
  let zeroCountA = 0;
  let zeroCountB = 0;
  let oneSidedDomainCount = 0;

  for (const env of sampleEnvs) {
    const dA = evaluateAlgebraicExpression(resA, env);
    const dB = evaluateAlgebraicExpression(resB, env);
    if (dA !== null) validCountA++;
    if (dB !== null) validCountB++;
    if ((dA === null) !== (dB === null)) {
      oneSidedDomainCount++;
      continue;
    }
    if (dA === null || dB === null) continue;
    validPairs += 1;
    validBothEnvs.push(env);
    if (Math.abs(dA) < 1e-8) zeroCountA += 1;
    if (Math.abs(dB) < 1e-8) zeroCountB += 1;
    diffs.push(dB - dA);
    if (Math.abs(dA) > 1e-8) {
      ratios.push(dB / dA);
    }
  }

  // Everywhere-undefined expression (e.g. `16/0` or `sqrt(-5)`) on either equation -> strictly invalid
  // UNLESS it's a shifted 1-variable domain like `sqrt(x - 100) = 2` where 1D root finder below verifies domain!
  if ((validCountA === 0 || validCountB === 0) && effectiveVars.length === 0) {
    return { valid: false, errorType: "non_equivalent" };
  }

  // 0. Identity check (`2(x + 1) = 2x + 2 => 0 = 0`):
  //    When BOTH equations evaluate to `|residual| < 1e-8` across >= 4 sample points (and same domain), both are identities!
  if (validPairs >= 4 && oneSidedDomainCount === 0) {
    const isIdentityA = zeroCountA === validPairs;
    const isIdentityB = zeroCountB === validPairs;
    if (isIdentityA && isIdentityB) {
      return { valid: true };
    }
    if (isIdentityA !== isIdentityB) {
      return { valid: false, errorType: "non_equivalent" };
    }
  }

  // 1. Non-zero constant scalar multiple (`D_B(vars) === c * D_A(vars)`, `c != 0`) when domains agree
  //    (If Step A had variable denominators dropped in Step B, defer to root-set conservation so `(x-2)^2/(x-2) = 0 => x = 2` is caught!)
  const droppedVarDenom =
    extractExplicitVariableDenominators([lhsA, rhsA]).length > 0 &&
    extractExplicitVariableDenominators([lhsB, rhsB]).length === 0;
  if (
    !droppedVarDenom &&
    validPairs >= 4 &&
    oneSidedDomainCount === 0 &&
    ratios.length >= 4
  ) {
    const c0 = ratios[0];
    const allSameRatio =
      Math.abs(c0) > 1e-12 &&
      ratios.every((r) => Math.abs(r - c0) <= 1e-6 * Math.abs(c0));
    if (allSameRatio) {
      return { valid: true };
    }
  }

  // 2. 1-Variable Multi-Scale Root-Set & Domain Conservation Check:
  //    Handles rational equations (`120/x = 4 => x = 30`), domain-shifted radicals (`sqrt(x - 5) = 2 => x - 5 = 4 => x = 9`),
  //    variable `e` (`1/e + 1/(e+2) = 3/4`), multi-roots (`x^2 = 4 => x = 2 or x = -2`), dropped roots, and extraneous roots!
  if (effectiveVars.length === 1 && /^[a-z]$/.test(effectiveVars[0])) {
    const v = effectiveVars[0];
    const rootsA = findVerifiedRealRoots(resA, v, {
      fixedEnv: fixedEulerEnv,
      hintTexts,
    });
    const rootsB = findVerifiedRealRoots(resB, v, {
      fixedEnv: fixedEulerEnv,
      hintTexts,
    });

    if (
      rootsA.length >= 1 &&
      rootsA.length <= 12 &&
      areRootArraysBijective(rootsA, rootsB, resA, resB, v, fixedEulerEnv)
    ) {
      return { valid: true };
    }

    // Zero-real-root equations: NEVER blindly accept `rootsA.length === 0 && rootsB.length === 0`
    // (which would accept `x^2 - 4x + 7 = 0 => (x - 2)^2 + 99 = 0`!).
    // Only allow a zero-root non-constant-ratio transition when explicit variable denominators exist (e.g. `(x^2 + 7)/(x^2 + 1) = 0 => x^2 + 7 = 0`)
    // AND clearing those denominators makes `resB * denomB` a non-zero constant scalar multiple of `resA * denomA` (with non-vanishing ratio)!
    if (rootsA.length === 0 && rootsB.length === 0 && validPairs >= 4) {
      const denomsA = extractExplicitVariableDenominators([lhsA, rhsA]);
      const denomsB = extractExplicitVariableDenominators([lhsB, rhsB]);
      if ((denomsA.length > 0 || denomsB.length > 0) && ratios.length >= 4) {
        const ratioSign = Math.sign(ratios[0]);
        const nonVanishingSameSign =
          ratioSign !== 0 &&
          ratios.every((r) => Math.abs(r) > 1e-9 && Math.sign(r) === ratioSign);
        const uniqueA = [...new Set(denomsA)];
        const uniqueB = [...new Set(denomsB)];
        const clearedA =
          uniqueA.length > 0
            ? `(${resA}) * ${uniqueA.map((d) => `(${d})`).join(" * ")}`
            : resA;
        const clearedB =
          uniqueB.length > 0
            ? `(${resB}) * ${uniqueB.map((d) => `(${d})`).join(" * ")}`
            : resB;
        const clearedRatios: number[] = [];
        for (const env of validBothEnvs) {
          const cA = evaluateAlgebraicExpression(clearedA, env);
          const cB = evaluateAlgebraicExpression(clearedB, env);
          if (cA !== null && cB !== null && Math.abs(cA) > 1e-8) {
            clearedRatios.push(cB / cA);
          }
        }
        if (nonVanishingSameSign && clearedRatios.length >= 4) {
          const r0 = clearedRatios[0];
          if (
            Math.abs(r0) > 1e-12 &&
            clearedRatios.every((r) => Math.abs(r - r0) <= 1e-6 * Math.abs(r0))
          ) {
            return { valid: true };
          }
        }
      }
    }

    // Dropped root: R_B is a strict subset of R_A (or step B became undefined like `16/0`)
    if (rootsA.length > rootsB.length) {
      if (rootsB.length === 0 && validCountB === 0) {
        return { valid: false, errorType: "non_equivalent" };
      }
      if (rootsB.length >= 1 && isRootSubset(rootsB, rootsA)) {
        return { valid: false, errorType: "non_equivalent" };
      }
    }

    // Extraneous root introduced (e.g. `x = 3 => x^2 = 9`, `sqrt(x + 2) = x => x + 2 = x^2`, `sqrt(x - 5) = -2 => x - 5 = 4`)
    if (
      rootsB.length > rootsA.length &&
      validCountA >= 1 &&
      isRootSubset(rootsA, rootsB)
    ) {
      return { valid: false, errorType: "extraneous_root" };
    }
  }

  // 3. Multi-Variable Algebraic Rearrangement / Clearing Denominators / Radical Squaring (`F = m*a => a = F/m`, `y + 5 = sqrt(x - 10) => (y + 5)^2 = x - 10`):
  //    Hold (n - 1) variables at domain-valid anchors (including shifted `> cMax` anchors like `x = 19.37`) and verify 1D fiber root-set conservation!
  if (effectiveVars.length >= 2 && effectiveVars.length <= 6 && validPairs >= 2) {
    const anchors: Array<Record<string, number>> = [];
    if (validBothEnvs.length > 0) {
      anchors.push(validBothEnvs[0]);
      // Include a shifted-domain valid anchor (`> cMax`) so `y + 5 = sqrt(x - 10)` tests `x > 10` along `y`!
      const shiftedValid = [...validBothEnvs]
        .reverse()
        .find((env) => effectiveVars.some((v) => Math.abs(env[v]) > Math.max(cMax, 8)));
      if (shiftedValid && !anchors.includes(shiftedValid)) {
        anchors.push(shiftedValid);
      }
      const midIdx = Math.floor(validBothEnvs.length / 2);
      if (validBothEnvs[midIdx] && !anchors.includes(validBothEnvs[midIdx])) {
        anchors.push(validBothEnvs[midIdx]);
      }
    }
    if (anchors.length === 0) {
      anchors.push(sampleEnvs[2], sampleEnvs[6]);
    }

    let matchedNonEmptyFibers = 0;
    let fiberMismatch = false;
    let sawExtraneousSuperset = false;
    let sawDroppedSubset = false;

    for (const anchor of anchors) {
      for (const v of effectiveVars) {
        const fixedEnv: Record<string, number> = { ...fixedEulerEnv };
        for (const otherV of effectiveVars) {
          if (otherV !== v) fixedEnv[otherV] = anchor[otherV];
        }
        const rA = findVerifiedRealRoots(resA, v, {
          fixedEnv,
          hintTexts,
          fastFiberMode: true,
        });
        const rB = findVerifiedRealRoots(resB, v, {
          fixedEnv,
          hintTexts,
          fastFiberMode: true,
        });
        if (!areRootArraysBijective(rA, rB, resA, resB, v, fixedEnv)) {
          fiberMismatch = true;
          if (rB.length > rA.length && isRootSubset(rA, rB)) {
            sawExtraneousSuperset = true;
          } else if (rA.length > rB.length && rB.length >= 1 && isRootSubset(rB, rA)) {
            sawDroppedSubset = true;
          }
          break;
        }
        if (rA.length >= 1) {
          matchedNonEmptyFibers += 1;
        }
      }
      if (fiberMismatch) break;
    }

    if (!fiberMismatch && matchedNonEmptyFibers >= 2 && oneSidedDomainCount === 0) {
      return { valid: true };
    }
    if (!fiberMismatch && matchedNonEmptyFibers >= 2 && oneSidedDomainCount > 0) {
      // Only allow one-sided domain difference when it comes from isolated rational denominator poles (e.g. `F = m*a => a = F/m` at `m = 0`),
      // NEVER open-interval domain expansion like `y = sqrt(x)^2 => y = x`!
      const hasSlash = [lhsA, rhsA, lhsB, rhsB].some((s) => s.includes("/"));
      const hasRestrictedFunc = /\b(?:sqrt|ln|log|asin|acos)\b|√/i.test(
        hintTexts.join(" ")
      );
      if (hasSlash && !hasRestrictedFunc) {
        return { valid: true };
      }
      return { valid: false, errorType: "extraneous_root" };
    }
    if (sawExtraneousSuperset) {
      return { valid: false, errorType: "extraneous_root" };
    }
    if (sawDroppedSubset) {
      return { valid: false, errorType: "non_equivalent" };
    }
  }

  if (validPairs < 4) {
    return { valid: false, errorType: "non_equivalent" };
  }

  // Classify why equivalence broke
  const expandedBrackets =
    /[()[\]]/.test(`${lhsA} ${rhsA}`) && !/[()[\]]/.test(`${lhsB} ${rhsB}`);
  const diff0 = diffs[0] ?? 0;
  const isConstantShift =
    diffs.length >= 4 &&
    Math.abs(diff0) > 1e-6 &&
    diffs.every((d) => Math.abs(d - diff0) < 1e-5);

  return {
    valid: false,
    errorType:
      isConstantShift && !expandedBrackets
        ? "sign_or_constant"
        : "coefficient_or_distribution",
  };
}

function looksLikeConversationalProseLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;

  // Natural-language question mark (`?` / `？`) or explicit conversational help phrases
  if (/[?？]/.test(trimmed)) return true;
  if (
    /怎么|如何|为什么|為什麼|老师|老師|请问|請問|哪里|哪裡|どう|なぜ|教え|어떻게|왜|선생님|맞나요|틀렸|bagaimana|mengapa|tolong|cikgu/i.test(
      trimmed
    )
  ) {
    return true;
  }

  // Strip known math functions & multi-root disjunction words first
  const withoutMathKeywords = trimmed
    .replace(
      /\b(?:sqrt|asin|acos|atan|arcsin|arccos|arctan|sin|cos|tan|cot|sec|csc|abs|log|exp|ln|kos|pi|or|and|atau|dan)\b/gi,
      ""
    )
    .replace(/または|および|또는|및|或|和|與|与|原式/g, "");

  const proseWords = withoutMathKeywords.match(/\b[a-zA-Z]{3,}\b/g) ?? [];
  if (proseWords.length >= 2) return true;

  // CJK/Hangul sentence text (2+ chars) when line is not a valid parseable equation
  if (/[\u3040-\u9FFF\uAC00-\uD7AF]{2,}/.test(withoutMathKeywords)) {
    return true;
  }

  if (!/[=<>≤≥≠+\-*/^\d]/.test(trimmed)) return true;
  return false;
}

/**
 * Deterministic Algebraic Step-by-Step Working Checker:
 * Evaluates multi-line student derivations (`2k - 6 = 10 => 2k = 16 => k = 8`, `1/x + 1/(x+2) = 3/4 => ...`, `(x+3)^2 => x^2 + 9`)
 * and pinpoints the exact first line transition (`Step k -> Step k+1`) where equivalence broke!
 */
export function diagnoseStepByStepWorking(
  rawStepsText: string,
  locale: LocaleCode = "zh-CN"
): WorkingStepDiagnosis | null {
  const rawSteps = splitWorkingSteps(rawStepsText);
  if (rawSteps.length < 2) return null;

  const explicitArrow = hasExplicitStepArrow(rawStepsText);
  // Filter out natural-language follow-up questions / conversational prose when no explicit `=>` arrow was used
  const steps = explicitArrow
    ? rawSteps
    : rawSteps.filter((s) => !looksLikeConversationalProseLine(s));
  if (steps.length < 2) {
    return null;
  }

  // Resolve leading continuation `= expr` lines:
  // If an earlier line established an equation `LHS = RHS`, carry `LHS` forward so `2x + 3 = 7 + 4` -> `= 11` becomes `2x + 3 = 11`!
  const effectiveSteps: string[] = [];
  let carriedEquationLhs: string | null = null;
  for (const s of steps) {
    const norm = normalizeAnswerText(s);
    if (norm.startsWith("=")) {
      const rest = norm.replace(/^=\s*/, "").trim();
      if (carriedEquationLhs !== null && !rest.includes("=")) {
        effectiveSteps.push(`${carriedEquationLhs} = ${rest}`);
      } else {
        effectiveSteps.push(rest);
      }
      continue;
    }
    if (!hasInequalityOperator(s) && norm.includes("=")) {
      const eqParts = norm.split("=");
      if (
        eqParts.length === 2 &&
        eqParts[0].trim() &&
        !/\b(?:or|and|atau|dan)\b|または|および|또는|및|或|和|與|与|と|,/i.test(norm)
      ) {
        carriedEquationLhs = eqParts[0].trim();
      } else {
        carriedEquationLhs = null;
      }
      effectiveSteps.push(norm);
    } else {
      carriedEquationLhs = null;
      effectiveSteps.push(norm);
    }
  }

  let checkedTransitions = 0;
  let brokenIssue: WorkingStepTransitionIssue | undefined;

  for (let i = 0; i < steps.length - 1; i++) {
    const rawA = steps[i];
    const rawB = steps[i + 1];

    // 1. Reject unsupported inequality operators (`>=`, `<=`, `>`, `<`, `≥`, `≤`, `≠`, `!=`) — never claim equivalence!
    if (hasInequalityOperator(rawA) || hasInequalityOperator(rawB)) {
      checkedTransitions += 1;
      brokenIssue = {
        fromStepIndex: i + 1,
        toStepIndex: i + 2,
        fromStepText: rawA,
        toStepText: rawB,
        errorType: "non_equivalent",
      };
      break;
    }

    const effA = effectiveSteps[i];
    const effB = effectiveSteps[i + 1];

    // 2. Equation-to-equation transition (`LHS_A = RHS_A` -> `LHS_B = RHS_B`, including multi-root disjunctions)
    if (effA.includes("=") || effB.includes("=")) {
      checkedTransitions += 1;
      const parsedA = parseNormalizedEquationStep(effA);
      const parsedB = parseNormalizedEquationStep(effB);
      if (!parsedA || !parsedB) {
        brokenIssue = {
          fromStepIndex: i + 1,
          toStepIndex: i + 2,
          fromStepText: rawA,
          toStepText: rawB,
          errorType: "non_equivalent",
        };
        break;
      }

      const check = checkEquationTransition(
        parsedA.lhs,
        parsedA.rhs,
        parsedB.lhs,
        parsedB.rhs
      );
      if (!check.valid) {
        brokenIssue = {
          fromStepIndex: i + 1,
          toStepIndex: i + 2,
          fromStepText: rawA,
          toStepText: rawB,
          errorType: check.errorType ?? "non_equivalent",
        };
        break;
      }
      continue;
    }

    // 3. Expression simplification chain (e.g. `3(x - 2) + 4` -> `= 3x - 2 + 4`)
    const exprA = effA.replace(/^=\s*/, "").trim();
    const exprB = effB.replace(/^=\s*/, "").trim();

    checkedTransitions += 1;
    if (!canParseAlgebraicExpression(exprA) || !canParseAlgebraicExpression(exprB)) {
      brokenIssue = {
        fromStepIndex: i + 1,
        toStepIndex: i + 2,
        fromStepText: rawA,
        toStepText: rawB,
        errorType: "non_equivalent",
      };
      break;
    }

    // Verify neither expression has division-by-zero (`16/0`) or everywhere-non-finite evaluation
    const exprVars = [
      ...new Set([
        ...extractExpressionVariables(exprA),
        ...extractExpressionVariables(exprB),
      ]),
    ].sort();
    const exprCMax = extractMaxNumericConstant([exprA, exprB]);
    const exprEnvs = [
      ...buildDynamicSampleEnvironments(exprVars),
      ...(exprVars.length >= 1 ? buildShiftedTutorEnvs(exprVars, exprCMax, {}) : []),
    ];
    const finiteSamples = exprEnvs.filter(
      (env) =>
        evaluateAlgebraicExpression(exprA, env) !== null &&
        evaluateAlgebraicExpression(exprB, env) !== null
    );

    if (finiteSamples.length < 4) {
      brokenIssue = {
        fromStepIndex: i + 1,
        toStepIndex: i + 2,
        fromStepText: rawA,
        toStepText: rawB,
        errorType: "non_equivalent",
      };
      break;
    }

    if (!areAlgebraicExpressionsEquivalent(exprA, exprB)) {
      const expandedBrackets =
        /[()[\]]/.test(exprA) && !/[()[\]]/.test(exprB);
      const d0 =
        (evaluateAlgebraicExpression(exprB, finiteSamples[0]) ?? 0) -
        (evaluateAlgebraicExpression(exprA, finiteSamples[0]) ?? 0);
      const d1 =
        (evaluateAlgebraicExpression(exprB, finiteSamples[1]) ?? 0) -
        (evaluateAlgebraicExpression(exprA, finiteSamples[1]) ?? 0);
      const isConstShift = Math.abs(d0 - d1) < 1e-5;
      brokenIssue = {
        fromStepIndex: i + 1,
        toStepIndex: i + 2,
        fromStepText: rawA,
        toStepText: rawB,
        errorType:
          isConstShift && !expandedBrackets
            ? "sign_or_constant"
            : "coefficient_or_distribution",
      };
      break;
    }
  }

  if (checkedTransitions === 0) return null;

  if (!brokenIssue) {
    const localizedSummary = uiPick(
      locale,
      c(
        `✅ **逐行步骤等价校验通过（共 ${steps.length} 步）**！\n你的每一步代数变形都保持了严格的等式/代数等价性。请检查是否已化到最简形式，直接填入左侧答案框提交吧！`,
        `✅ **Step-by-Step Equivalence Verified (${steps.length} steps)**!\nEvery algebraic transition in your working preserves equivalence. Double-check simplest form and submit your final value!`,
        `✅ **途中式の行ごと同値チェック完了（全 ${steps.length} ステップ合格）**！\nすべての式変形が数学的な同値性を正しく保っています。最も簡単な形になっているか確認して解答欄から提出しましょう！`,
        `✅ **단계별 풀이 동치 검증 통과 (총 ${steps.length}단계)**!\n모든 대수 변형 단계가 등식 동치성을 정확히 유지하고 있습니다. 기약 형태인지 확인한 뒤 답안란에 제출하십시오!`,
        `✅ **Semakan Kesetaraan Langkah demi Langkah Lulus (${steps.length} langkah)**!\nSetiap langkah transformasi algebra anda adalah setara. Pastikan bentuk termudah dan hantar jawapan anda!`
      )
    );
    return {
      totalSteps: steps.length,
      steps,
      allStepsValid: true,
      localizedSummary,
      englishSummary: `✅ Step-by-Step Equivalence Verified (${steps.length} steps)! Every algebraic transition preserves equivalence.`,
    };
  }

  const { fromStepIndex, toStepIndex, fromStepText, toStepText, errorType } =
    brokenIssue;

  const hintByType =
    errorType === "sign_or_constant"
      ? c(
          `常数项或移项符号在跨过等号时出现了偏差（移项变号或正负数加减失误）。试着在原第 ${fromStepIndex} 步等号两边同时做相同的加减运算，重新写出第 ${toStepIndex} 步会是什么？`,
          `The constant term shifted inconsistently (likely a transposition sign flip or signed arithmetic slip). Try applying the exact same inverse operation to BOTH sides of Step ${fromStepIndex} — what should Step ${toStepIndex} become?`,
          `定数項または移項時の符号にずれが生じています（移項の符号反転ミスまたは正負の計算ミス）。ステップ ${fromStepIndex} の両辺に同じ逆演算を行うと、ステップ ${toStepIndex} はどうなりますか？`,
          `상수항 또는 이항 부호에서 오차가 발생했습니다(이항 시 부호 반전 누락 또는 부호 계산 실수). ${fromStepIndex}단계 양변에 똑같은 역연산을 적용하면 ${toStepIndex}단계는 어떻게 바뀝니까?`,
          `Sebutan pemalar berubah secara tidak konsisten (kemungkinan kesilapan tanda semasa pemindahan sebutan). Cuba lakukan operasi songsang yang sama pada KEDUA-DUA belah Langkah ${fromStepIndex} — apakah Langkah ${toStepIndex} yang betul?`
        )
      : errorType === "extraneous_root"
        ? c(
            `第 ${fromStepIndex} 步到第 ${toStepIndex} 步引入了增根（例如等式两边平方或同乘含未知数的因式导致解集扩大，包含了不满足原方程或定义域的多余解）。请把解代回第 ${fromStepIndex} 步检验哪些才是原方程的有效根！`,
            `The transition from Step ${fromStepIndex} to Step ${toStepIndex} introduced an extraneous root (e.g., squaring both sides or multiplying by a variable expression expanded the solution set). Substitute back into Step ${fromStepIndex} to check which roots actually satisfy the original equation!`,
            `ステップ ${fromStepIndex} からステップ ${toStepIndex} で無縁解（増根）が生じ、解の同値性が崩れています（両辺の2乗や文字式の乗算により解集合が広がっています）。元のステップ ${fromStepIndex} に代入して定義域と適否を確認しましょう！`,
            `${fromStepIndex}단계에서 ${toStepIndex}단계로 넘어갈 때 무연근(증근)이 추가되어 해집합의 동치성이 깨졌습니다(양변 제곱이나 미지수 식을 곱하면 원래 방정식을 만족하지 않는 근이 생길 수 있습니다). ${fromStepIndex}단계에 대입하여 유효한 근만 남는지 검산해 보십시오!`,
            `Peralihan daripada Langkah ${fromStepIndex} ke Langkah ${toStepIndex} memperkenalkan punca palsu (contohnya mengkuasadua kedua-dua belah atau mendarab dengan ungkapan pemboleh ubah mengembangkan set penyelesaian). Gantikan semula ke dalam Langkah ${fromStepIndex} untuk menyemak punca yang sah!`
          )
        : errorType === "non_equivalent"
          ? c(
              `第 ${fromStepIndex} 步到第 ${toStepIndex} 步破坏了解集同解性或包含无效运算（例如开平方漏掉负根、约去含未知数因式导致丢根、除以 0 或混入不等号）。请检查原方程的全部有效根是否都得到了保留？`,
              `The transition from Step ${fromStepIndex} to Step ${toStepIndex} lost solution equivalence or introduced an invalid operation (e.g., dropping a root when taking square roots or dividing by a variable factor, dividing by zero, or using an inequality). Are all valid roots of Step ${fromStepIndex} preserved?`,
              `ステップ ${fromStepIndex} からステップ ${toStepIndex} で解の同値性が崩れたか、無効な演算（平方根での負の解の脱落、文字因数での除算による解の消失、ゼロ除算、不等号の混入など）が含まれています。元の式のすべての解が保たれているか確認しましょう！`,
              `${fromStepIndex}단계에서 ${toStepIndex}단계로 넘어갈 때 해집합의 동치성이 깨졌거나 유효하지 않은 연산(제곱근에서 음근 누락, 미지수 인수로 나누어 근 손실, 0으로 나누기, 부등호 혼입 등)이 포함되었습니다. ${fromStepIndex}단계의 모든 유효한 해가 보존되었는지 확인하십시오!`,
              `Peralihan daripada Langkah ${fromStepIndex} ke Langkah ${toStepIndex} menghilangkan kesetaraan punca atau mengandungi operasi tidak sah (contohnya tercicir punca negatif, pembahagian dengan sifar, atau ketaksamaan). Adakah semua punca sah daripada Langkah ${fromStepIndex} dikekalkan?`
            )
          : c(
              `系数分配或乘除变形不等价（请检查去括号分配律是否乘到了每一项，或两边同除以系数时是否遗漏某一项）。重新核对第 ${fromStepIndex} 步到第 ${toStepIndex} 步的系数变化吧！`,
              `Coefficient scaling or bracket expansion broke equivalence (check whether every term inside parentheses or across both sides was multiplied/divided equally). Re-check the coefficients from Step ${fromStepIndex} to Step ${toStepIndex}!`,
              `係数の処理またはカッコの展開で同値性が崩れています（分配法則ですべての項に掛けたか、両辺を同じ係数で割ったか確認しましょう）。ステップ ${fromStepIndex} からステップ ${toStepIndex} の係数を見直してみてください！`,
              `계수 처리 또는 괄호 전개에서 동치성이 깨졌습니다(분배법칙이 모든 항에 적용되었는지, 양변을 같은 계수로 나누었는지 확인하십시오). ${fromStepIndex}단계에서 ${toStepIndex}단계로 갈 때의 계수를 다시 점검해 보십시오!`,
              `Pengembangan kurungan atau pembahagian pekali tidak setara (semak sama ada setiap sebutan didarab/dibahagi secara sekata). Semak semula pekali dari Langkah ${fromStepIndex} ke Langkah ${toStepIndex}!`
            );

  const localizedSummary = uiPick(
    locale,
    c(
      `🔍 **逐行步骤诊断结果：第 ${fromStepIndex} 步 → 第 ${toStepIndex} 步开始不等价！**\n• 第 ${fromStepIndex} 步：\`${fromStepText}\`\n• 第 ${toStepIndex} 步：\`${toStepText}\` ⚠️\n\n💡 **苏格拉底纠偏提问**：${hintByType.zh}`,
      `🔍 **Step-by-Step Check: Equivalence broke between Step ${fromStepIndex} → Step ${toStepIndex}!**\n• Step ${fromStepIndex}: \`${fromStepText}\`\n• Step ${toStepIndex}: \`${toStepText}\` ⚠️\n\n💡 **Socratic Check**: ${hintByType.en}`,
      `🔍 **途中式ステップ診断：ステップ ${fromStepIndex} → ステップ ${toStepIndex} で同値性が崩れています！**\n• ステップ ${fromStepIndex}：\`${fromStepText}\`\n• ステップ ${toStepIndex}：\`${toStepText}\` ⚠️\n\n💡 **ソクラテス式チェック**：${hintByType.ja ?? hintByType.en}`,
      `🔍 **단계별 풀이 진단: ${fromStepIndex}단계 → ${toStepIndex}단계에서 동치성이 깨졌습니다!**\n• ${fromStepIndex}단계: \`${fromStepText}\`\n• ${toStepIndex}단계: \`${toStepText}\` ⚠️\n\n💡 **소크라테스 점검 질문**: ${hintByType.ko ?? hintByType.en}`,
      `🔍 **Semakan Langkah: Kesetaraan terputus antara Langkah ${fromStepIndex} → Langkah ${toStepIndex}!**\n• Langkah ${fromStepIndex}: \`${fromStepText}\`\n• Langkah ${toStepIndex}: \`${toStepText}\` ⚠️\n\n💡 **Soalan Sokratik**: ${hintByType.ms ?? hintByType.en}`
    )
  );

  return {
    totalSteps: steps.length,
    steps,
    allStepsValid: false,
    firstBrokenTransition: brokenIssue,
    localizedSummary,
    englishSummary: `🔍 Step-by-Step Check: Equivalence broke at Step ${fromStepIndex} (\`${fromStepText}\`) → Step ${toStepIndex} (\`${toStepText}\`). ${hintByType.en}`,
  };
}

const LOCALE_LANGUAGE_NAME: Record<LocaleCode, string> = {
  "zh-CN": "Simplified Chinese (简体中文)",
  "zh-TW": "Traditional Chinese (繁體中文)",
  en: "English",
  ja: "Japanese (日本語)",
  ko: "Korean (한국어)",
  ms: "Bahasa Melayu",
};

/**
 * KG-Grounded Socratic AI Tutor:
 *   1. Injects Canonical Topic Mastery Criteria, Regional Standard Code, Upstream Prerequisites, Scaffolds, and Detected Misconception.
 *   2. Enforces a Zero-Bypass Privacy Shield gate over system instructions, problem text, wrong attempts, and ALL chat messages before any external LLM call.
 *   3. Never dumps the final answer on Turn 1 — guides step-by-step via Socratic questioning.
 */
export async function generateSocraticTutorReply(
  req: SocraticTutorRequest
): Promise<SocraticTutorResponse> {
  const regionMeta = REGIONS_DATA.find((r) => r.code === req.regionCode);
  const locale: LocaleCode = req.locale ?? regionMeta?.primaryLocale ?? "zh-CN";

  const topic = getTopicById(req.topicId);
  const alignment = ALL_REGIONAL_ALIGNMENTS.find(
    (a) => a.topicId === req.topicId && a.regionCode === req.regionCode
  );
  const prereqEdges = getDirectPrerequisites(req.topicId, true);
  const prereqNames = prereqEdges
    .map((e) => {
      const pt = getTopicById(e.prerequisiteId);
      return pt ? localizeText(pt.title, locale, false) : undefined;
    })
    .filter((x): x is string => Boolean(x));

  const groundedStandardCode = alignment?.standardCode ?? `${req.regionCode}-CORE`;

  const matchedMisconception = req.detectedMisconceptionTag
    ? topic?.microLesson.misconceptions.find(
        (m) => m.tag === req.detectedMisconceptionTag
      ) ??
      ALL_CANONICAL_TOPICS.flatMap((t) => t.microLesson.misconceptions).find(
        (m) => m.tag === req.detectedMisconceptionTag
      )
    : undefined;
  const misconceptionObj =
    matchedMisconception ?? topic?.microLesson.misconceptions[0];

  const topicTitleLoc = topic ? localizeText(topic.title, locale, false) : req.topicId;
  const intuitionLoc = topic ? localizeText(topic.microLesson.intuition, locale, false) : "";
  const miscLabelLoc = misconceptionObj
    ? localizeText(misconceptionObj.label, locale, false)
    : "";
  const miscTipLoc = misconceptionObj
    ? localizeText(misconceptionObj.remediationTip, locale, false)
    : "";

  const userTurns = req.messages.filter((m) => m.role === "user");
  const lastUserMsg = (userTurns[userTurns.length - 1]?.content ?? "").trim();

  // Deterministic Algebraic Step-by-Step Working Checker (triggers explicitly or on multi-step equations)
  const looksLikeMultiStepWorking =
    Boolean(req.checkStepsMode) ||
    (/(?:\r?\n|=>|->|⇒|⟹|→)/.test(lastUserMsg) &&
      /[=<>≤≥≠+\-*/^]/.test(lastUserMsg));
  const stepDiagnosis = looksLikeMultiStepWorking
    ? diagnoseStepByStepWorking(lastUserMsg, locale)
    : null;

  const scrubForExternalLlm = (rawText: string): string =>
    sanitizeForExternalAi({
      rawText,
      userId: req.userId ?? "tutor_session",
      displayName: req.displayName,
      regionCode: req.regionCode,
    }).sanitizedText;

  const safeQuestionPrompt = req.question
    ? scrubForExternalLlm(localizePrompt(req.question, locale, false))
    : "";
  const safeWrongAnswer = req.studentWrongAnswer
    ? scrubForExternalLlm(req.studentWrongAnswer)
    : "";

  const rawSystemInstruction = [
    `You are the OmniGraph K12 Socratic Tutor strictly grounded in the Knowledge Graph.`,
    `Active Region & Standard: ${req.regionCode} (${groundedStandardCode})`,
    `Micro-Topic: ${topicTitleLoc} (${topic?.title.en ?? ""})`,
    `Core Intuition & Formula: ${intuitionLoc} | ${topic?.microLesson.coreFormula ?? ""}`,
    `Upstream Prerequisites: ${prereqNames.join(", ") || "Root Node"}`,
    req.question
      ? `Active Problem: ${safeQuestionPrompt} (Internal answer key — DO NOT reveal directly on Turn 1: ${req.question.answer})`
      : "",
    safeWrongAnswer ? `Student's recent attempt: ${safeWrongAnswer}` : "",
    stepDiagnosis
      ? `Verified Algebraic Step Check: ${scrubForExternalLlm(stepDiagnosis.englishSummary)}`
      : "",
    misconceptionObj
      ? `Watch for misconception [${misconceptionObj.tag}]: ${miscLabelLoc} — Remediation: ${miscTipLoc}`
      : "",
    `Pedagogical Rule: Keep replies concise (<120 words). Acknowledge the student's effort, point to the relevant prerequisite principle, and ask ONE specific guiding step question without giving away the final answer!`,
    `Language Rule: Respond strictly in ${LOCALE_LANGUAGE_NAME[locale]}${
      req.bilingual && locale !== "en" ? " paired with concise English" : ""
    }. Never output Simplified Chinese unless locale is zh-CN.`,
  ]
    .filter(Boolean)
    .join("\n");

  // Zero-Bypass PII Gate across final assembled prompt and ALL user/assistant messages
  const sanitizedSystemInstruction = scrubForExternalLlm(rawSystemInstruction);
  const sanitizedMessages: TutorChatMessage[] = req.messages.map((m) => ({
    role: m.role,
    content: scrubForExternalLlm(m.content),
  }));

  // 1. Optional Live Gemini API integration
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sanitizedSystemInstruction }] },
            contents: sanitizedMessages.map((m) => ({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: m.content }],
            })),
            generationConfig: { temperature: 0.4, maxOutputTokens: 350 },
          }),
        }
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          return {
            reply: text,
            provider: "gemini",
            groundedStandardCode,
            referencedPrerequisites: prereqNames,
            stepDiagnosis,
          };
        }
      }
    } catch {
      // Fall through cleanly to deterministic KG Socratic engine
    }
  }

  // 2. Optional Live OpenAI-compatible / AI Gateway API integration
  const openaiKey = process.env.OPENAI_API_KEY || process.env.AI_GATEWAY_API_KEY;
  if (openaiKey) {
    const defaultBase = process.env.OPENAI_API_KEY
      ? "https://api.openai.com/v1"
      : "https://ai-gateway.vercel.sh/v1";
    const baseUrl = (process.env.OPENAI_BASE_URL || defaultBase).replace(
      /\/$/,
      ""
    );
    try {
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model:
            process.env.OPENAI_MODEL ||
            (process.env.OPENAI_API_KEY ? "gpt-4o-mini" : "openai/gpt-4o-mini"),
          temperature: 0.4,
          max_tokens: 350,
          messages: [
            { role: "system", content: sanitizedSystemInstruction },
            ...sanitizedMessages,
          ],
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) {
          return {
            reply: text,
            provider: "openai",
            groundedStandardCode,
            referencedPrerequisites: prereqNames,
            stepDiagnosis,
          };
        }
      }
    } catch {
      // Fall through cleanly to deterministic KG Socratic engine
    }
  }

  // 3. Built-in Multi-Turn KG-Grounded Socratic Heuristic Coach + Step Checker (6-Locale Native!)
  if (stepDiagnosis) {
    const finalStepReply =
      req.bilingual && locale !== "en"
        ? `${stepDiagnosis.localizedSummary}\n\n---\n${stepDiagnosis.englishSummary}`
        : stepDiagnosis.localizedSummary;
    return {
      reply: finalStepReply,
      provider: "socratic_kg_engine",
      groundedStandardCode,
      referencedPrerequisites: prereqNames,
      stepDiagnosis,
    };
  }

  const scaffolds = req.question?.scaffolds ?? [];
  const turnIdx = Math.max(0, userTurns.length - 1);

  const prevScaffoldRaw =
    scaffolds[Math.min(Math.max(0, turnIdx - 1), Math.max(0, scaffolds.length - 1))];
  const matchedPrevScaffold =
    prevScaffoldRaw &&
    lastUserMsg !== "" &&
    prevScaffoldRaw.expectedAnswer !== "" &&
    (lastUserMsg.toLowerCase().includes(prevScaffoldRaw.expectedAnswer.toLowerCase()) ||
      (prevScaffoldRaw.expectedAnswerEn &&
        lastUserMsg
          .toLowerCase()
          .includes(prevScaffoldRaw.expectedAnswerEn.toLowerCase())));

  let primaryReply = "";
  let englishCompanion = "";

  if (turnIdx === 0 || (!matchedPrevScaffold && turnIdx === 1 && scaffolds.length > 0)) {
    const s0 = scaffolds[0] ? localizeScaffold(scaffolds[0], locale) : null;
    const s0En = scaffolds[0] ? localizeScaffold(scaffolds[0], "en") : null;
    const fallbackStepLoc = topic?.microLesson.steps[0]?.checkQuestion
      ? localizeText(topic.microLesson.steps[0].checkQuestion, locale, false)
      : uiPick(
          locale,
          c(
            "你能先写出本题用到的核心公式或第一步关系式吗？",
            "What is the first intermediate quantity or formula we need here?",
            "まずこの問題で使う基本公式や最初のステップを書き出せますか？",
            "먼저 이 문제에 쓰이는 핵심 공식이나 첫 단계를 적어 보시겠습니까?",
            "Apakah formula utama atau kuantiti perantaraan pertama yang diperlukan?"
          )
        );

    if (misconceptionObj && (req.detectedMisconceptionTag || req.studentWrongAnswer)) {
      primaryReply = uiPick(
        locale,
        c(
          `我注意到你容易掉进「**${miscLabelLoc}**」这个常见陷阱！\n\n💡 **图谱锚点提示（${groundedStandardCode}）**：${miscTipLoc}\n\n我们先不急着写最终答案，试着回答第 1 小步：\n👉 **${s0 ? s0.prompt : fallbackStepLoc}**`,
          `Watch out for the common misconception **"${miscLabelLoc}"**!\n\n💡 **KG Anchor (${groundedStandardCode})**: ${miscTipLoc}\n\nLet's pause before the final answer and check Step 1:\n👉 **${s0 ? s0.prompt : fallbackStepLoc}**`,
          `よくあるつまずき「**${miscLabelLoc}**」に注意しましょう！\n\n💡 **単元アンカー（${groundedStandardCode}）**：${miscTipLoc}\n\n最終解答の前に、まずステップ1を確認しましょう：\n👉 **${s0 ? s0.prompt : fallbackStepLoc}**`,
          `자주 발생하는 오개념 '**${miscLabelLoc}**' 함정에 주의하십시오!\n\n💡 **지식그래프 앵커 (${groundedStandardCode})**: ${miscTipLoc}\n\n최종 답을 적기 전에 먼저 1단계를 확인해 보십시오:\n👉 **${s0 ? s0.prompt : fallbackStepLoc}**`,
          `Berhati-hati dengan salah tanggapan lazim **"${miscLabelLoc}"**!\n\n💡 **Sauh Graf (${groundedStandardCode})**: ${miscTipLoc}\n\nMari semak Langkah 1 terlebih dahulu:\n👉 **${s0 ? s0.prompt : fallbackStepLoc}**`
        )
      );
      englishCompanion = `Watch out for **"${misconceptionObj.label.en}"**! ${misconceptionObj.remediationTip.en}\n👉 **Step 1**: ${s0En ? s0En.prompt : "What is the first intermediate quantity we need?"}`;
    } else {
      const prereqLine =
        prereqNames.length > 0
          ? uiPick(
              locale,
              c(
                `🔗 本题调用了先修工具：**${prereqNames.join("、")}**。\n\n`,
                `🔗 Prerequisites invoked: **${prereqNames.join(", ")}**.\n\n`,
                `🔗 関連する前提単元：**${prereqNames.join("・")}**。\n\n`,
                `🔗 연계된 선수 개념: **${prereqNames.join(", ")}**.\n\n`,
                `🔗 Prasyarat berkaitan: **${prereqNames.join(", ")}**.\n\n`
              )
            )
          : "";
      primaryReply = uiPick(
        locale,
        c(
          `很好的提问！在「**${topicTitleLoc}**」（课标 \`${groundedStandardCode}\`）中，核心直觉是：${intuitionLoc}\n\n${prereqLine}让我们拆解第 1 步：\n👉 **${s0 ? s0.prompt : fallbackStepLoc}**`,
          `Great question! In **${topicTitleLoc}** (\`${groundedStandardCode}\`), the core intuition is: ${intuitionLoc}\n\n${prereqLine}Let's break down Step 1:\n👉 **${s0 ? s0.prompt : fallbackStepLoc}**`,
          `良い質問です！「**${topicTitleLoc}**」（基準 \`${groundedStandardCode}\`）の核心イメージは：${intuitionLoc}\n\n${prereqLine}ステップ1から一緒に解きましょう：\n👉 **${s0 ? s0.prompt : fallbackStepLoc}**`,
          `좋은 질문입니다! '**${topicTitleLoc}**'(성취기준 \`${groundedStandardCode}\`)의 핵심 직관은 다음과 같습니다: ${intuitionLoc}\n\n${prereqLine}1단계부터 차근차근 풀어 보십시오:\n👉 **${s0 ? s0.prompt : fallbackStepLoc}**`,
          `Soalan yang baik! Dalam **${topicTitleLoc}** (\`${groundedStandardCode}\`), intuisi utamanya ialah: ${intuitionLoc}\n\n${prereqLine}Mari mulakan dengan Langkah 1:\n👉 **${s0 ? s0.prompt : fallbackStepLoc}**`
        )
      );
      englishCompanion = `Core intuition (${groundedStandardCode}): ${topic?.microLesson.intuition.en ?? ""}\n👉 **Step 1**: ${s0En ? s0En.prompt : "Which expression should we simplify first?"}`;
    }
  } else if (matchedPrevScaffold && scaffolds.length > 1 && turnIdx <= scaffolds.length) {
    const prevLoc = localizeScaffold(prevScaffoldRaw, locale);
    const nextRaw = scaffolds[Math.min(turnIdx, scaffolds.length - 1)];
    const nextLoc = localizeScaffold(nextRaw, locale);
    const nextEn = localizeScaffold(nextRaw, "en");
    primaryReply = uiPick(
      locale,
      c(
        `✅ 太棒了，中间量 **${prevLoc.expected}** 算得完全准确！\n\n乘胜追击，来看下一步推导：\n👉 **${nextLoc.prompt}**（提示：${nextLoc.hint}）`,
        `✅ Spot on — **${prevLoc.expected}** is completely right!\n\nNow let's take the next step:\n👉 **${nextLoc.prompt}** (Hint: ${nextLoc.hint})`,
        `✅ 素晴らしい！中間値 **${prevLoc.expected}** は大正解です！\n\nこの調子で次のステップに進みましょう：\n👉 **${nextLoc.prompt}**（ヒント：${nextLoc.hint}）`,
        `✅ 정확합니다! 중간값 **${prevLoc.expected}** 계산이 완벽합니다!\n\n이어서 다음 단계를 유도해 보십시오:\n👉 **${nextLoc.prompt}** (힌트: ${nextLoc.hint})`,
        `✅ Tepat sekali — **${prevLoc.expected}** adalah betul!\n\nSekarang mari teruskan ke langkah seterusnya:\n👉 **${nextLoc.prompt}** (Petunjuk: ${nextLoc.hint})`
      )
    );
    englishCompanion = `✅ Spot on — **${localizeScaffold(prevScaffoldRaw, "en").expected}** is right! Next step:\n👉 **${nextEn.prompt}** (Hint: ${nextEn.hint})`;
  } else {
    const lastRaw = scaffolds[scaffolds.length - 1];
    const lastLoc = lastRaw ? localizeScaffold(lastRaw, locale) : null;
    const lastEn = lastRaw ? localizeScaffold(lastRaw, "en") : null;
    const rawFormula = topic?.microLesson.coreFormula ?? "";
    const formula = rawFormula.includes("$") ? rawFormula : rawFormula ? `\`${rawFormula}\`` : "";
    const koFormulaTarget = formula ? koP(formula, "을", "를") : "핵심 공식을";
    primaryReply = uiPick(
      locale,
      c(
        `思路已经非常接近终点啦！回顾核心关系式 ${formula}：\n${
          lastLoc ? `• 关键中间提示：${lastLoc.prompt}（线索：${lastLoc.hint}）\n` : ""
        }把你算出的数值填进作答框提交验证吧——如果某一步正负号或单位不确定，把你的算式发给我，我帮你逐行诊断！`,
        `You're right at the finish line! Review the core relation ${formula}:\n${
          lastLoc ? `• Key clue: ${lastLoc.prompt} (${lastLoc.hint})\n` : ""
        }Enter your result in the answer box to verify — or share your working if you'd like me to check your signs and units!`,
        `ゴールまであと少しです！基本式 ${formula} を確認しましょう：\n${
          lastLoc ? `• ヒント：${lastLoc.prompt}（手がかり：${lastLoc.hint}）\n` : ""
        }計算結果を解答欄に入力して確認してみましょう。途中式を送っていただければ符号や単位もチェックします！`,
        `거의 다 왔습니다! 핵심 관계식 ${koFormulaTarget} 다시 확인하십시오:\n${
          lastLoc ? `• 핵심 단서: ${lastLoc.prompt} (힌트: ${lastLoc.hint})\n` : ""
        }계산한 값을 답안란에 입력하여 제출하십시오. 부호나 단위가 헷갈리면 풀이 과정을 보내주십시오!`,
        `Anda hampir sampai ke jawapan akhir! Semak hubungan teras ${formula}:\n${
          lastLoc ? `• Petunjuk utama: ${lastLoc.prompt} (${lastLoc.hint})\n` : ""
        }Masukkan jawapan anda untuk pengesahan, atau kongsikan jalan kerja anda untuk semakan tanda dan unit!`
      )
    );
    englishCompanion = `You're right at the finish line! Apply ${formula} ${
      lastEn ? `(Hint: ${lastEn.hint})` : ""
    } and submit your answer!`;
  }

  const finalReply =
    req.bilingual && locale !== "en"
      ? `${primaryReply}\n\n---\n${englishCompanion}`
      : primaryReply;

  return {
    reply: finalReply,
    provider: "socratic_kg_engine",
    groundedStandardCode,
    referencedPrerequisites: prereqNames,
  };
}
