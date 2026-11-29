"use client";

import React, { useMemo } from "react";
import katex from "katex";

interface MathTextProps {
  text: string;
  className?: string;
  displayMode?: boolean;
}

export interface TokenizedMathSegment {
  isMath: boolean;
  displayMode?: boolean;
  raw: string;
  html?: string;
}

const CURRENCY_TOKEN = "\u0000CUR\u0000";

function hasUnwrappedNonAsciiProse(inner: string): boolean {
  const withoutTextMacros = inner.replace(
    /\\(?:text|mathrm|mathbf|mathit)\s*\{[^{}]*\}/g,
    ""
  );
  return /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\uFF01-\uFF5E\u3000-\u303F]/.test(
    withoutTextMacros
  );
}

/**
 * Protects bare currency `$` signs (`$85`, `$80 to $60, find $x$`, `$20-$50`, `$80, $$x=80$$`)
 * via a single-pass line scanner so valid digit-leading LaTeX (`$3/x$`, `$12 (x + 1)$`,
 * `$10 m$`, `$10 in$`, `$0$`, `$24^\circ\text{C}$`, `$100\%$`) is never broken.
 */
function protectBareCurrencyDollars(input: string): string {
  return input
    .split("\n")
    .map((line) => {
      let out = "";
      let i = 0;
      while (i < line.length) {
        if (line[i] === "$" && line[i + 1] === "$") {
          const closeBlock = line.indexOf("$$", i + 2);
          if (closeBlock !== -1) {
            out += line.slice(i, closeBlock + 2);
            i = closeBlock + 2;
            continue;
          }
        }
        if (line[i] === "$") {
          const closeIdx = line.indexOf("$", i + 1);
          if (closeIdx === -1) {
            out += CURRENCY_TOKEN;
            i += 1;
            continue;
          }
          // If closeIdx is actually the start of a `$$...$$` display formula, line[i] is an unmatched bare `$`
          if (line[closeIdx + 1] === "$") {
            out += CURRENCY_TOKEN;
            i += 1;
            continue;
          }
          const inner = line.slice(i + 1, closeIdx);
          const nextChar = line[closeIdx + 1] ?? "";
          const startsWithDigit = /^\d/.test(inner);
          const nextIsDigit = /\d/.test(nextChar);
          const endsWithNonMathTail =
            /(?:\s|[(\[\u2013\u2014\-+=,;:"\u201C\u2018])$/.test(inner);
          const hasLatexSyntax = /\\(?:[A-Za-z]+|%)|[_^{}]/.test(inner);
          const hasNonAsciiProse = hasUnwrappedNonAsciiProse(inner);
          const looksLikeCurrencyPair =
            startsWithDigit &&
            (nextIsDigit ||
              hasNonAsciiProse ||
              (!hasLatexSyntax &&
                (endsWithNonMathTail ||
                  /[,;:]\s*\p{L}{2,}|[!?]\s*\p{L}|\?/u.test(inner) ||
                  /\.\s+\p{L}/u.test(inner) ||
                  /\b\p{L}{2,}\s+\p{L}{2,}/u.test(inner))));

          if (looksLikeCurrencyPair) {
            out += CURRENCY_TOKEN;
            i += 1;
            continue;
          }
          out += line.slice(i, closeIdx + 1);
          i = closeIdx + 1;
          continue;
        }
        out += line[i];
        i += 1;
      }
      return out;
    })
    .join("\n");
}

/**
 * Tokenizes mixed prose + LaTeX (`$$...$$`, `\[...\]`, `\(...\)`, `$...$`) while safely
 * preserving escaped `\$`, prefixed currencies (`HK$`, `NT$`, `S$`, `SG$`, `US$`, `A$`, `AU$`,
 * `C$`, `CA$`, `NZ$`, `M$`), and bare dollar amounts without corrupting digit-leading math.
 */
export function tokenizeMathText(text: string, displayMode = false): TokenizedMathSegment[] {
  if (!text) return [];

  if (displayMode) {
    const trimmed = text.trim();
    const unwrapped =
      trimmed.startsWith("$$") && trimmed.endsWith("$$") && trimmed.length > 4
        ? trimmed.slice(2, -2)
        : trimmed.startsWith("$") &&
            trimmed.endsWith("$") &&
            trimmed.length > 2 &&
            !trimmed.slice(1, -1).includes("$")
          ? trimmed.slice(1, -1)
          : text;
    try {
      return [
        {
          isMath: true,
          displayMode: true,
          raw: unwrapped,
          html: katex.renderToString(unwrapped, {
            displayMode: true,
            throwOnError: false,
            strict: false,
            maxSize: 10,
            maxExpand: 100,
          }),
        },
      ];
    } catch {
      return [{ isMath: false, raw: text }];
    }
  }

  let protectedText = text
    .replace(/\\\$/g, CURRENCY_TOKEN)
    .replace(/\b(?:HK|NT|SG?|US|AU?|CA?|NZ|M)\$(?=\d)/g, (m) => `${m.slice(0, -1)}${CURRENCY_TOKEN}`);

  protectedText = protectBareCurrencyDollars(protectedText);

  const regex = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^\n$]+?\$)/g;
  const segments: TokenizedMathSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(protectedText)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        isMath: false,
        raw: protectedText.slice(lastIndex, match.index).replaceAll(CURRENCY_TOKEN, "$"),
      });
    }

    const token = match[0];
    const isBlock = token.startsWith("$$") || token.startsWith("\\[");
    const inner =
      token.startsWith("$$") || token.startsWith("\\[") || token.startsWith("\\(")
        ? token.slice(2, -2)
        : token.slice(1, -1);

    try {
      segments.push({
        isMath: true,
        displayMode: isBlock,
        raw: inner.replaceAll(CURRENCY_TOKEN, "$"),
        html: katex.renderToString(inner.replaceAll(CURRENCY_TOKEN, "\\$"), {
          displayMode: isBlock,
          throwOnError: false,
          strict: false,
          maxSize: 10,
          maxExpand: 100,
        }),
      });
    } catch {
      segments.push({
        isMath: false,
        raw: token.replaceAll(CURRENCY_TOKEN, "$"),
      });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < protectedText.length) {
    segments.push({
      isMath: false,
      raw: protectedText.slice(lastIndex).replaceAll(CURRENCY_TOKEN, "$"),
    });
  }

  return segments;
}

/**
 * Renders lightweight inline Markdown (`**bold**`, `*italic*`, `` `code` ``) and preserves line breaks /
 * leading indentation inside plain-text segments without touching math nodes.
 */
function renderFormattedProse(raw: string, keyPrefix: string): React.ReactNode {
  const lines = raw.split("\n");
  return lines.map((line, lineIdx) => {
    const leadingMatch = line.match(/^( +)/);
    const normalizedLine = leadingMatch
      ? "\u00A0".repeat(leadingMatch[1].length) + line.slice(leadingMatch[1].length)
      : line;

    const inlineNodes: React.ReactNode[] = [];
    const inlineRe =
      /(`[^`\n]+`|\*\*[^*\n]+\*\*|(?<![*\d\w)\]}])\*(?!\s|\*)([^*\n]+?)(?<!\s|\*)\*(?![*\d\w(\[{]))/g;
    let last = 0;
    let m: RegExpExecArray | null;
    let tokIdx = 0;

    while ((m = inlineRe.exec(normalizedLine)) !== null) {
      if (m.index > last) {
        inlineNodes.push(normalizedLine.slice(last, m.index));
      }
      const tok = m[0];
      if (tok.startsWith("`") && tok.endsWith("`")) {
        inlineNodes.push(
          <code
            key={`${keyPrefix}-c-${lineIdx}-${tokIdx++}`}
            className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[0.92em] text-amber-200 border border-slate-700/70 print:bg-slate-100 print:text-slate-900 print:border-slate-300"
          >
            {tok.slice(1, -1)}
          </code>
        );
      } else if (tok.startsWith("**") && tok.endsWith("**")) {
        inlineNodes.push(
          <strong
            key={`${keyPrefix}-b-${lineIdx}-${tokIdx++}`}
            className="font-bold text-current print:text-slate-950"
          >
            {tok.slice(2, -2)}
          </strong>
        );
      } else if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
        inlineNodes.push(
          <em key={`${keyPrefix}-i-${lineIdx}-${tokIdx++}`} className="italic text-current">
            {tok.slice(1, -1)}
          </em>
        );
      }
      last = inlineRe.lastIndex;
    }

    if (last < normalizedLine.length) {
      inlineNodes.push(normalizedLine.slice(last));
    }

    return (
      <React.Fragment key={`${keyPrefix}-ln-${lineIdx}`}>
        {lineIdx > 0 && <br />}
        {inlineNodes}
      </React.Fragment>
    );
  });
}

export function MathText({
  text,
  className = "",
  displayMode = false,
}: MathTextProps) {
  const segments = useMemo(() => tokenizeMathText(text, displayMode), [text, displayMode]);

  return (
    <span className={className}>
      {segments.map((seg, idx) =>
        seg.isMath && seg.html ? (
          <span
            key={idx}
            dangerouslySetInnerHTML={{ __html: seg.html }}
          />
        ) : (
          <React.Fragment key={idx}>
            {renderFormattedProse(seg.raw, `seg-${idx}`)}
          </React.Fragment>
        )
      )}
    </span>
  );
}
