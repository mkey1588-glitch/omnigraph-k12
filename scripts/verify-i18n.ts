import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import type { LocaleCode, RegionCode } from "../src/types/taxonomy";
import { REGIONS_DATA, SUBJECTS_DATA } from "../src/data/regions-and-subjects";
import {
  ALL_CANONICAL_TOPICS,
  ALL_QUESTION_TEMPLATES,
  ALL_REGIONAL_ALIGNMENTS,
  CANONICAL_EDGES,
} from "../src/data/canonical-graph";
import {
  LOCALE_OPTIONS,
  SEED_ASSIGNMENT_I18N,
  SEED_CLASSROOM_I18N,
  SEED_PACT_REWARD_I18N,
  SEED_RELATIONSHIP_I18N,
  SEED_USER_I18N,
  findSimplifiedOnlyChars,
  getLocalizedGradeLabel,
  getLocalizedRegionProfile,
  getRegionDisplayName,
  localizeAlignment,
  localizeChoice,
  localizeClassroomName,
  localizeExplanation,
  localizePactReward,
  localizePrompt,
  localizeScaffold,
  localizeSvgDiagram,
  localizeText,
  localizeUserName,
  formatCreatorDisplayName,
  hasForeignScriptForLocale,
  toTraditionalChinese,
  uiPick,
  type UiCopy,
} from "../src/lib/i18n";
import { koP } from "../src/lib/engines/item-generator-shared";
import { generateQuestion } from "../src/lib/engines/item-generator";
import { generateSocraticTutorReply } from "../src/lib/engines/socratic-tutor";
import {
  analyzeCapturedWrongQuestion,
  buildSmartExamPapers,
} from "../src/lib/engines/smart-capture-and-paper";
import { getLocalizedPrivacyRegime } from "../src/lib/engines/privacy-shield";
import { validateCustomEdgeAcyclic } from "../src/lib/engines/irt-engine";
import {
  CANVAS_COPY,
  FOOTER_COPY,
  NAV_COPY,
  WIDGET_COPY,
  getLoadingText,
} from "../src/lib/i18n/ui-common";
import {
  DIAGNOSE_COPY,
  EXPLORE_COPY,
  STUDENT_DASHBOARD_COPY,
} from "../src/lib/i18n/copy-student-core";
import {
  AUTH_COPY,
  CAPTURE_COPY,
  WRONG_BOOK_COPY,
  getCaptureSamplePresets,
  getPiiSandboxSample,
} from "../src/lib/i18n/copy-capture-clearance-auth";
import {
  PAPER_COPY,
  PARENT_COPY,
  PRINT_COPY,
  STUDIO_COPY,
  TEACHER_COPY,
  localizeCreatorName,
} from "../src/lib/i18n/copy-educator-parent";
import { collectItemI18nGaps } from "./item-i18n-coverage";
import { collectTopicI18nGaps } from "./topic-i18n-coverage";

const CJK_RE = /[\u3400-\u9FFF]/;
const KANA_RE = /[\u3040-\u30FF]/;
const HANGUL_RE = /[\uAC00-\uD7AF]/;
// Mainland-China-only simplified characters that do NOT exist in Japanese Shinjitai Kanji
const CN_ONLY_NON_JP_RE =
  /[这们个为动进连选过运还远适门问间阅难页项顺须风飞马验鱼鸟计认训议记讲论设访证评识诉词译试诗话诚询该详语误说请诸诺读课调谈谋谓谢谨谱针钉钙钛钠钢钥钦钧钩钱钳铁铃铅铜铝铭银链销锁锂锅锋锌锐错锡锦键锯锰锻镇镍镜纠红纤约级纪纬纯纱纲纳纵纷纸纹纺纽线练组绅细织终绍经绑绒结绕绘给络绝绞统绢绣继绩绪续绰绳维绵综绿缅缆缓缔缕编缘缚缝缠缩]/g;

function walkTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...walkTsxFiles(full));
    } else if (ent.isFile() && full.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

const BAD_ZH_TW_POLYSEMY_RE = /皇後|乾路|乾擾|題乾|主乾|合並|竪|沈澱/;

function assertCleanForLocale(text: string, locale: LocaleCode, context: string): void {
  if (!text) return;
  if (locale === "en" || locale === "ms") {
    assert.equal(
      CJK_RE.test(text) || KANA_RE.test(text) || HANGUL_RE.test(text),
      false,
      `[${locale}] Foreign CJK/Kana/Hangul leaked in ${context}: "${text.slice(0, 120)}"`
    );
  } else if (locale === "zh-CN") {
    assert.equal(
      KANA_RE.test(text) || HANGUL_RE.test(text),
      false,
      `[zh-CN] Foreign Kana/Hangul leaked in ${context}: "${text.slice(0, 120)}"`
    );
  } else if (locale === "zh-TW") {
    assert.equal(
      KANA_RE.test(text) || HANGUL_RE.test(text),
      false,
      `[zh-TW] Foreign Kana/Hangul leaked in ${context}: "${text.slice(0, 120)}"`
    );
    const simp = findSimplifiedOnlyChars(text);
    assert.equal(
      simp.length,
      0,
      `[zh-TW] Simplified-only chars [${simp.join("")}] leaked in ${context}: "${text.slice(0, 120)}"`
    );
    assert.equal(
      BAD_ZH_TW_POLYSEMY_RE.test(text),
      false,
      `[zh-TW] Polysemy typo matched in ${context}: "${text.slice(0, 120)}"`
    );
  } else if (locale === "ko") {
    assert.equal(
      CJK_RE.test(text) || KANA_RE.test(text),
      false,
      `[ko] Foreign CJK/Kana leaked in ${context}: "${text.slice(0, 120)}"`
    );
  } else if (locale === "ja") {
    const cnOnly = Array.from(new Set(text.match(CN_ONLY_NON_JP_RE) ?? []));
    const twHkLeak = /國中|國小|課綱|香港中學/.test(text);
    assert.equal(
      cnOnly.length === 0 && !HANGUL_RE.test(text) && !twHkLeak,
      true,
      `[ja] Chinese/Hangul leaked in ${context}: "${text.slice(0, 120)}"`
    );
  }
}

async function main(): Promise<void> {
  console.log("🌍 Running OmniGraph K12 Comprehensive 6-Locale × 9-Region Zero-Leak Audit...");

  const allLocales: LocaleCode[] = LOCALE_OPTIONS.map((o) => o.code);

  // 1. Static TSX scan: ZERO CJK characters in src/app/**/*.tsx and src/components/**/*.tsx
  const rootDir = process.cwd();
  const tsxFiles = [
    ...walkTsxFiles(path.join(rootDir, "src/app")),
    ...walkTsxFiles(path.join(rootDir, "src/components")),
  ];
  let tsxViolations = 0;
  for (const file of tsxFiles) {
    const content = fs.readFileSync(file, "utf8");
    const lines = content.split("\n");
    lines.forEach((line, idx) => {
      if (CJK_RE.test(line)) {
        console.error(
          `  ❌ Hardcoded CJK in ${path.relative(rootDir, file)}:${idx + 1}: ${line.trim()}`
        );
        tsxViolations++;
      }
      if (/\[["']zh-CN["']\]/.test(line)) {
        console.error(
          `  ❌ Direct ["zh-CN"] index in ${path.relative(rootDir, file)}:${idx + 1}: ${line.trim()}`
        );
        tsxViolations++;
      }
    });
  }
  assert.equal(tsxViolations, 0, `Found ${tsxViolations} hardcoded CJK lines in TSX files!`);
  console.log(`  ✔ Static TSX Scan: 0 hardcoded CJK characters across ${tsxFiles.length} .tsx files`);

  // 1b. Static React Rules of Hooks AST Gate: ZERO hooks after early `return` or inside conditional/loop blocks
  const HOOK_NAME_RE = /^use[A-Z0-9]/;
  let hookOrderViolations = 0;
  for (const file of tsxFiles) {
    const content = fs.readFileSync(file, "utf8");
    const sf = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function inspectFunctionBody(body: ts.Block, fnLabel: string): void {
      let seenTopLevelReturn = false;
      function containsReturn(stmt: ts.Statement): boolean {
        if (ts.isReturnStatement(stmt)) return true;
        if (ts.isBlock(stmt)) return stmt.statements.some(containsReturn);
        if (ts.isIfStatement(stmt)) {
          return (
            containsReturn(stmt.thenStatement) ||
            (stmt.elseStatement ? containsReturn(stmt.elseStatement) : false)
          );
        }
        return false;
      }
      function scanNestedForIllegalHook(node: ts.Node, inConditionalOrLoop: boolean): void {
        if (
          ts.isFunctionDeclaration(node) ||
          ts.isFunctionExpression(node) ||
          ts.isArrowFunction(node)
        ) {
          return;
        }
        if (ts.isCallExpression(node)) {
          let calleeName = "";
          if (ts.isIdentifier(node.expression)) {
            calleeName = node.expression.text;
          } else if (ts.isPropertyAccessExpression(node.expression)) {
            calleeName = node.expression.name.text;
          }
          if (HOOK_NAME_RE.test(calleeName) && (inConditionalOrLoop || seenTopLevelReturn)) {
            const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
            console.error(
              `  ❌ React Rules of Hooks violation in ${path.relative(rootDir, file)}:${line + 1} (${fnLabel}): ${calleeName}() called ${seenTopLevelReturn ? "after early return" : "inside conditional/loop"}`
            );
            hookOrderViolations++;
          }
        }
        const nextCond =
          inConditionalOrLoop ||
          ts.isIfStatement(node) ||
          ts.isConditionalExpression(node) ||
          ts.isForStatement(node) ||
          ts.isForOfStatement(node) ||
          ts.isForInStatement(node) ||
          ts.isWhileStatement(node) ||
          ts.isSwitchStatement(node);
        ts.forEachChild(node, (child) => scanNestedForIllegalHook(child, nextCond));
      }
      for (const stmt of body.statements) {
        scanNestedForIllegalHook(stmt, false);
        if (containsReturn(stmt)) {
          seenTopLevelReturn = true;
        }
      }
    }
    function visitAst(node: ts.Node): void {
      if (ts.isFunctionDeclaration(node) && node.name && node.body) {
        const name = node.name.text;
        if (/^[A-Z]/.test(name) || HOOK_NAME_RE.test(name)) {
          inspectFunctionBody(node.body, name);
        }
      } else if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.initializer &&
        (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)) &&
        ts.isBlock(node.initializer.body)
      ) {
        const name = node.name.text;
        if (/^[A-Z]/.test(name) || HOOK_NAME_RE.test(name)) {
          inspectFunctionBody(node.initializer.body, name);
        }
      }
      ts.forEachChild(node, visitAst);
    }
    visitAst(sf);
  }
  assert.equal(hookOrderViolations, 0, `Found ${hookOrderViolations} React Rules of Hooks violation(s)!`);
  console.log(`  ✔ Static React Hooks Gate: 0 conditional or post-early-return hooks across ${tsxFiles.length} .tsx files`);

  // 2. Canonical Subjects, Topics, Micro-Lessons, Misconceptions & Edges across all 6 locales
  for (const locale of allLocales) {
    for (const subj of SUBJECTS_DATA) {
      assertCleanForLocale(localizeText(subj.name, locale, false), locale, `subject.name(${subj.id})`);
      assertCleanForLocale(
        localizeText(subj.description, locale, false),
        locale,
        `subject.description(${subj.id})`
      );
    }

    for (const topic of ALL_CANONICAL_TOPICS) {
      assertCleanForLocale(localizeText(topic.title, locale, false), locale, `topic.title(${topic.id})`);
      assertCleanForLocale(
        localizeText(topic.domainI18n, locale, false),
        locale,
        `topic.domainI18n(${topic.id})`
      );
      assertCleanForLocale(
        localizeText(topic.description, locale, false),
        locale,
        `topic.description(${topic.id})`
      );
      assertCleanForLocale(
        localizeText(topic.homeCheckPrompt, locale, false),
        locale,
        `topic.homeCheckPrompt(${topic.id})`
      );
      assertCleanForLocale(
        localizeText(topic.microLesson.intuition, locale, false),
        locale,
        `topic.intuition(${topic.id})`
      );
      if (topic.microLesson.coreFormula) {
        assert.equal(
          CJK_RE.test(topic.microLesson.coreFormula),
          false,
          `coreFormula has CJK on ${topic.id}: ${topic.microLesson.coreFormula}`
        );
      }
      for (const mc of topic.masteryCriteria) {
        assertCleanForLocale(localizeText(mc, locale, false), locale, `masteryCriteria(${topic.id})`);
      }
      for (const st of topic.microLesson.steps) {
        assertCleanForLocale(localizeText(st.title, locale, false), locale, `step.title(${topic.id})`);
        assertCleanForLocale(localizeText(st.body, locale, false), locale, `step.body(${topic.id})`);
        if (st.checkQuestion) {
          assertCleanForLocale(
            localizeText(st.checkQuestion, locale, false),
            locale,
            `step.checkQuestion(${topic.id})`
          );
        }
      }
      for (const misc of topic.microLesson.misconceptions) {
        assertCleanForLocale(
          localizeText(misc.label, locale, false),
          locale,
          `misc.label(${topic.id}/${misc.tag})`
        );
        assertCleanForLocale(
          localizeText(misc.wrongPattern, locale, false),
          locale,
          `misc.wrongPattern(${topic.id}/${misc.tag})`
        );
        assertCleanForLocale(
          localizeText(misc.remediationTip, locale, false),
          locale,
          `misc.remediationTip(${topic.id}/${misc.tag})`
        );
      }
    }

    for (const edge of CANONICAL_EDGES) {
      assertCleanForLocale(
        localizeText(edge.reason, locale, false),
        locale,
        `edge.reason(${edge.prerequisiteId}->${edge.topicId})`
      );
    }
  }
  console.log(`  ✔ Canonical Data: all 9 subjects, 50 topics, micro-lessons & ${CANONICAL_EDGES.length} edges clean in 6 locales`);

  // 3. All 450 Regional Alignments + 9 Region Profiles + Seed Entities across all 6 locales
  const topicById = new Map(ALL_CANONICAL_TOPICS.map((t) => [t.id, t]));
  const regionByCode = new Map(REGIONS_DATA.map((r) => [r.code, r]));

  for (const locale of allLocales) {
    for (const reg of REGIONS_DATA) {
      assertCleanForLocale(getRegionDisplayName(reg.code, locale), locale, `regionName(${reg.code})`);
      const prof = getLocalizedRegionProfile(reg, locale, toTraditionalChinese);
      assertCleanForLocale(prof.labelWithSystem, locale, `prof.labelWithSystem(${reg.code})`);
      assertCleanForLocale(prof.schoolSystem, locale, `prof.schoolSystem(${reg.code})`);
      assertCleanForLocale(prof.curriculumName, locale, `prof.curriculumName(${reg.code})`);
      assertCleanForLocale(prof.privacyRegulation, locale, `prof.privacyRegulation(${reg.code})`);
      for (let g = 1; g <= 12; g++) {
        assertCleanForLocale(
          getLocalizedGradeLabel(reg, g, locale, toTraditionalChinese),
          locale,
          `gradeLabel(${reg.code}, G${g})`
        );
      }
    }

    for (const aln of ALL_REGIONAL_ALIGNMENTS) {
      const locAln = localizeAlignment(
        aln,
        topicById.get(aln.topicId),
        regionByCode.get(aln.regionCode),
        locale
      )!;
      assertCleanForLocale(locAln.localStageLabel, locale, `aln.stage(${aln.topicId},${aln.regionCode})`);
      assertCleanForLocale(locAln.textbookEdition, locale, `aln.edition(${aln.topicId},${aln.regionCode})`);
      assertCleanForLocale(locAln.localChapterTitle, locale, `aln.chapter(${aln.topicId},${aln.regionCode})`);
    }

    for (const [id, u] of Object.entries(SEED_USER_I18N)) {
      assertCleanForLocale(u.name[locale], locale, `seedUser.name(${id})`);
      assertCleanForLocale(u.track[locale], locale, `seedUser.track(${id})`);
    }
    for (const [id, cls] of Object.entries(SEED_CLASSROOM_I18N)) {
      assertCleanForLocale(cls[locale], locale, `seedClass(${id})`);
    }
    for (const [id, asg] of Object.entries(SEED_ASSIGNMENT_I18N)) {
      assertCleanForLocale(asg[locale], locale, `seedAssign(${id})`);
    }
    for (const [id, rel] of Object.entries(SEED_RELATIONSHIP_I18N)) {
      assertCleanForLocale(rel[locale], locale, `seedRel(${id})`);
    }
    for (const [id, pact] of Object.entries(SEED_PACT_REWARD_I18N)) {
      assertCleanForLocale(pact[locale], locale, `seedPact(${id})`);
    }
  }
  console.log("  ✔ Alignments & Personas: 2,700 regional alignment views + all seeded entities clean in 6 locales");

  // 4. All 150 Parameterized Question Templates across all 6 locales
  for (const tpl of ALL_QUESTION_TEMPLATES) {
    const inst = generateQuestion({
      templateId: tpl.id,
      seed: "verify_i18n_seed",
      regionCode: "US",
      variantIndex: 1,
    });
    for (const locale of allLocales) {
      // ja / ko / ms are checked against their own script rules (native item-bank translations)
      const checkLoc: LocaleCode = locale;
      assertCleanForLocale(localizePrompt(inst, locale, false), checkLoc, `prompt(${tpl.id})`);
      assertCleanForLocale(localizeExplanation(inst, locale, false), checkLoc, `expl(${tpl.id})`);
      const svg = localizeSvgDiagram(inst.svgDiagram, locale);
      if (svg) assertCleanForLocale(svg, checkLoc, `svg(${tpl.id})`);
      for (const ch of inst.choices ?? []) {
        assertCleanForLocale(localizeChoice(ch, locale, false), checkLoc, `choice(${tpl.id})`);
      }
      for (const sc of inst.scaffolds) {
        const sLoc = localizeScaffold(sc, locale);
        assertCleanForLocale(sLoc.prompt, checkLoc, `sc.prompt(${tpl.id})`);
        assertCleanForLocale(sLoc.hint, checkLoc, `sc.hint(${tpl.id})`);
        assertCleanForLocale(sLoc.expected, checkLoc, `sc.expected(${tpl.id})`);
      }
    }
  }
  console.log("  ✔ Item Bank: all 150 parameterized templates × 6 locales verified zero Chinese leakage");

  // 5. Backend Engines (Socratic Tutor, Smart Capture, Exam Builder, Privacy Shield, DAG Cycle Guard)
  const regionForLocale: Record<LocaleCode, RegionCode> = {
    "zh-CN": "CN",
    "zh-TW": "HK",
    en: "US",
    ja: "JP",
    ko: "KR",
    ms: "MY",
  };

  for (const locale of allLocales) {
    const rCode = regionForLocale[locale];
    const q = generateQuestion({
      topicId: "mt_phy_ohm_law",
      difficulty: "standard",
      seed: "tutor_i18n",
      regionCode: rCode,
    });

    const tutorRes = await generateSocraticTutorReply({
      topicId: "mt_phy_ohm_law",
      regionCode: rCode,
      locale,
      bilingual: false,
      question: q,
      studentWrongAnswer: "18",
      detectedMisconceptionTag: "misc_ohm_parallel_add",
      messages: [{ role: "user", content: "18?" }],
    });
    assertCleanForLocale(tutorRes.reply, locale, `socraticTutor.reply(${locale})`);
    for (const pName of tutorRes.referencedPrerequisites) {
      assertCleanForLocale(pName, locale, `socraticTutor.prereq(${locale})`);
    }

    const capRes = analyzeCapturedWrongQuestion({
      sanitizedQuestionText: "Parallel circuit R1=6 ohm and R2=12 ohm using Ohm's law 1/R",
      studentWrongAnswer: "18",
      regionCode: rCode,
      locale,
      seed: "cap_i18n",
    });
    assertCleanForLocale(capRes.analysisSummary, locale, `capture.summary(${locale})`);
    assertCleanForLocale(capRes.matchedPrimary.title, locale, `capture.title(${locale})`);
    assertCleanForLocale(capRes.detectedMisconception.label, locale, `capture.misc(${locale})`);

    const paperRes = buildSmartExamPapers({
      regionCode: rCode,
      locale,
      subjectId: "math",
      topicIds: ["mt_math_rational_eq", "mt_math_quad_complete_sq", "mt_math_ratio_percent"],
      totalItems: 4,
      ratio: { basicPct: 25, standardPct: 50, challengePct: 25 },
      paperSeed: "paper_i18n",
    });
    assertCleanForLocale(paperRes.paperTitle, locale, `paper.title(${locale})`);
    for (const row of paperRes.blueprint) {
      assertCleanForLocale(row.topicTitle, locale, `paper.rowTitle(${locale})`);
      assertCleanForLocale(row.localChapterTitle, locale, `paper.rowChapter(${locale})`);
    }

    const priv = getLocalizedPrivacyRegime(rCode, locale);
    assertCleanForLocale(priv.regulationName, locale, `privacy.name(${locale})`);
    assertCleanForLocale(priv.summary, locale, `privacy.summary(${locale})`);

    const cyc = validateCustomEdgeAcyclic(
      CANONICAL_EDGES,
      { topicId: "mt_math_linear_eq_one", prerequisiteId: "mt_phy_ohm_law" },
      locale
    );
    assertCleanForLocale(cyc.reason ?? "", locale, `cycleGuard(${locale})`);
  }
  console.log("  ✔ Backend Engines: Socratic Tutor, Smart Capture, Exam Builder, Privacy Shield & Cycle Guard clean in 6 locales");

  // 6. All 15 UI Copy Dictionaries & Helper Presets across all 6 locales
  const uiDictionaries: Record<string, unknown> = {
    CANVAS_COPY,
    FOOTER_COPY,
    NAV_COPY,
    WIDGET_COPY,
    STUDENT_DASHBOARD_COPY,
    EXPLORE_COPY,
    DIAGNOSE_COPY,
    WRONG_BOOK_COPY,
    CAPTURE_COPY,
    AUTH_COPY,
    TEACHER_COPY,
    PAPER_COPY,
    STUDIO_COPY,
    PARENT_COPY,
    PRINT_COPY,
  };

  let uiEntriesChecked = 0;
  function walkUiCopy(node: unknown, ctxPath: string): void {
    if (!node || typeof node !== "object") return;
    const rec = node as Record<string, unknown>;
    if (
      typeof rec.zh === "string" &&
      typeof rec.en === "string" &&
      typeof rec.ja === "string" &&
      typeof rec.ko === "string" &&
      typeof rec.ms === "string"
    ) {
      uiEntriesChecked++;
      for (const locale of allLocales) {
        assertCleanForLocale(
          uiPick(locale, rec as unknown as UiCopy),
          locale,
          `${ctxPath}[${locale}]`
        );
      }
      return;
    }
    for (const [k, v] of Object.entries(rec)) {
      walkUiCopy(v, `${ctxPath}.${k}`);
    }
  }

  for (const [dictName, dictVal] of Object.entries(uiDictionaries)) {
    walkUiCopy(dictVal, dictName);
  }

  for (const locale of allLocales) {
    assertCleanForLocale(getLoadingText(locale), locale, `getLoadingText(${locale})`);
    assertCleanForLocale(getPiiSandboxSample(locale), locale, `getPiiSandboxSample(${locale})`);
    assertCleanForLocale(
      localizeCreatorName("王知行老师 Ms. Evelyn Wang", locale),
      locale,
      `localizeCreatorName(${locale})`
    );
    for (const preset of getCaptureSamplePresets(locale)) {
      assertCleanForLocale(preset.label, locale, `capturePreset.label(${locale})`);
      assertCleanForLocale(preset.stem, locale, `capturePreset.stem(${locale})`);
      assertCleanForLocale(preset.wrongAns, locale, `capturePreset.wrongAns(${locale})`);
    }
  }
  console.log(
    `  ✔ UI Copy Dictionaries: ${uiEntriesChecked} 6-locale UI copy entries & presets verified clean across 15 modules`
  );

  // 7. Native ja / ko / ms coverage gates (item bank + knowledge-graph teaching content)
  const itemCov = collectItemI18nGaps();
  if (itemCov.gaps.length > 0) {
    for (const g of itemCov.gaps.slice(0, 15)) {
      console.error(`  ❌ [${g.templateId}] ${g.field} (${g.locale}) ${g.problem} :: ${g.sample}`);
    }
  }
  assert.equal(
    itemCov.gaps.length,
    0,
    `Item bank has ${itemCov.gaps.length} ja/ko/ms gap(s). Run: pnpm exec tsx scripts/item-i18n-coverage.ts`
  );
  console.log(`  ✔ Item Bank Native Coverage: ${itemCov.instances} instances fully translated into ja / ko / ms`);

  const topicCov = collectTopicI18nGaps();
  if (topicCov.gaps.length > 0) {
    for (const g of topicCov.gaps.slice(0, 15)) {
      console.error(`  ❌ [${g.id}] ${g.field} (${g.locale}) ${g.problem} :: ${g.sample}`);
    }
  }
  assert.equal(
    topicCov.gaps.length,
    0,
    `Knowledge-graph content has ${topicCov.gaps.length} ja/ko/ms gap(s). Run: pnpm exec tsx scripts/topic-i18n-coverage.ts`
  );
  console.log(`  ✔ Knowledge-Graph Native Coverage: ${topicCov.checked} topics & edges fully translated into ja / ko / ms`);

  // 8. Round 2 Regression Invariants (s2tw chemistry subscript, Japanese Shinjitai names, Korean koP, Malay spoiler guard)
  assert.equal(toTraditionalChinese("改下标会变成"), "改下標會變成");
  assert.equal(toTraditionalChinese("分子式右下角下标").includes("索引"), false);
  assert.equal(toTraditionalChinese("挣扎"), "掙扎");
  assert.equal(toTraditionalChinese("商 8 余 3"), "商 8 餘 3");
  assert.equal(toTraditionalChinese("Python 循环代码与程序运行"), "Python 迴圈程式碼與程式執行");

  assert.equal(localizeUserName({ id: "stu_custom_jp", displayName: "高橋 学" }, "ja"), "高橋 学");
  assert.equal(
    localizeClassroomName({ id: "cls_jp1", name: "中学3年 数学クラス" }, "ja"),
    "中学3年 数学クラス"
  );
  assert.equal(
    localizePactReward({ id: "pact_jp1", rewardTitle: "週末の科学館に行こう" }, "ja"),
    "週末の科学館に行こう"
  );
  assert.equal(
    localizePactReward({ id: "pact_leo", rewardTitle: "Custom Astronomy Night" }, "en"),
    "Custom Astronomy Night"
  );

  assert.equal(koP("$\\frac{1}{2}$", "을", "를"), "$\\frac{1}{2}$을");
  assert.equal(koP("$\\frac{2}{3}$", "을", "를"), "$\\frac{2}{3}$를");
  assert.equal(koP("$x^{2}$", "을", "를"), "$x^{2}$을");
  assert.equal(koP("60 km/h", "으로", "로"), "60 km/h로");
  assert.equal(koP("에너지(kJ)", "을", "를"), "에너지(kJ)를");
  assert.equal(koP("시간(10 + 5 + 5)", "을", "를"), "시간(10 + 5 + 5)을");

  const tradeTopic = ALL_CANONICAL_TOPICS.find((t) => t.id === "mt_his_trade_demographics");
  assert.ok(tradeTopic);
  const tradeMsCheck = localizeText(tradeTopic.microLesson.steps[0].checkQuestion!, "ms", false);
  assert.equal(/iaitu\s+150/i.test(tradeMsCheck), false, "Malay quick-check must not leak iaitu 150");

  // Round 3 Third-Order Linguistic Guards
  assert.equal(toTraditionalChinese("十日台风与十余个数周房间里定律里"), "十日颱風與十餘個數週房間裡定律裡");
  assert.equal(toTraditionalChinese("支持这一结论与导出公式"), "支持這一結論與導出公式");
  assert.equal(hasForeignScriptForLocale("刘洋", "ja"), true);
  assert.equal(hasForeignScriptForLocale("公园野餐", "ja"), true);
  assert.equal(hasForeignScriptForLocale("高橋 学", "ja"), false);
  assert.equal(formatCreatorDisplayName("tea_real::王知行", "en"), "tea_real");
  assert.equal(formatCreatorDisplayName("tea_real::王知行", "zh-CN"), "王知行");
  assert.equal(koP("`a^2 + b^2 = c^2`", "을", "를"), "`a^2 + b^2 = c^2`을");
  assert.equal(koP("$30^{\\circ}$", "을", "를"), "$30^{\\circ}$를");
  assert.equal(koP("$m$", "을", "를"), "$m$을");
  assert.equal(koP("$x = h$", "을", "를"), "$x = h$를");
  assert.equal(koP("변화량(10 - (-2))", "을", "를"), "변화량(10 - (-2))을");
  assert.equal(koP("다항식 (x + 2)", "을", "를"), "다항식 (x + 2)를");
  console.log("  ✔ Round 2 & Round 3 i18n Regression Guards: s2tw, Japanese Shinjitai/Mainland filter, Korean koP & Malay spoiler guard passed");

  console.log("🎉 ALL I18N ZERO-LEAK AUDIT CHECKS PASSED!");
}

main().catch((err) => {
  console.error("❌ i18n verification failed:", err);
  process.exit(1);
});
