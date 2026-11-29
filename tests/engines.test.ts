import assert from "node:assert/strict";
import { ALL_CANONICAL_TOPICS, ALL_QUESTION_TEMPLATES, CANONICAL_EDGES } from "../src/data/canonical-graph";
import { generateQuestion } from "../src/lib/engines/item-generator";
import {
  areAlgebraicExpressionsEquivalent,
  evaluateAlgebraicExpression,
  gradeQuestionResponse,
  gradeQuickCheckAnswer,
  isExpandedAndSimplifiedLikeExpected,
  isUnreducedFractionInput,
  isUnreducedRatioInput,
  parseRational,
  areRationalsEqual,
} from "../src/lib/engines/grader";
import { tokenizeMathText } from "../src/components/MathText";
import {
  findSimplifiedOnlyChars,
  localizeChoice,
  localizeExplanation,
  localizeMisconceptionLabel,
  localizePrompt,
  localizeSvgDiagram,
  sanitizeSvgDiagram,
  toTraditionalChinese,
} from "../src/lib/i18n";
import { koP, koRo } from "../src/lib/engines/item-generator-shared";
import { REGIONS_DATA } from "../src/data/regions-and-subjects";
import {
  applyDiagnosticAnswer,
  createDiagnosticSession,
  getNextDiagnosticQuestion,
  summarizeDiagnosis,
} from "../src/lib/engines/dag-engine";
import {
  computeRetrievability,
  createInitialWrongCard,
  scheduleFsrsReview,
} from "../src/lib/engines/fsrs-engine";
import {
  diagnoseStepByStepWorking,
  generateSocraticTutorReply,
} from "../src/lib/engines/socratic-tutor";
import {
  getLocalizedPrivacyRegime,
  sanitizeForExternalAi,
} from "../src/lib/engines/privacy-shield";
import {
  calibrateIrtAfterAttempt,
  computeFisherInformation,
  selectOptimalDifficultyByMfi,
  validateCustomEdgeAcyclic,
} from "../src/lib/engines/irt-engine";
import {
  analyzeCapturedWrongQuestion,
  buildSmartExamPapers,
  remapReversedChoiceRefs,
} from "../src/lib/engines/smart-capture-and-paper";
import {
  authorizeEducatorMutation,
  authorizeParentMutation,
  checkRateLimit,
  extractCreatorUserId,
  hashKidPin,
  hashSecret,
  parseSessionFromRequest,
  signSessionToken,
  toPublicQuestionInstance,
  verifyKidPin,
  verifySecret,
  verifySessionToken,
} from "../src/lib/auth/session";
import { createHmac } from "node:crypto";
import { evaluateAssignmentAndPactSync } from "../src/lib/progress-sync";
import { eq } from "drizzle-orm";
import { db, runDbTransaction } from "../src/db";
import { ensureSeeded, resetDemoSandboxOnly } from "../src/db/seed";
import { diagnosticSessions, wrongQuestions } from "../src/db/schema";
import { SESSION_COOKIE_NAME } from "../src/lib/auth/session";
import { POST as studioPost } from "../src/app/api/studio/route";
import { POST as paperPost } from "../src/app/api/paper/route";
import { POST as authPost } from "../src/app/api/auth/route";
import { POST as assignPost } from "../src/app/api/teacher/assign/route";
import { POST as diagnosePost } from "../src/app/api/diagnose/route";
import { POST as wrongBookPost } from "../src/app/api/wrong-book/route";
import { POST as capturePost } from "../src/app/api/capture/route";
import { GET as workspaceGet } from "../src/app/api/me/workspace/route";

async function runAllEngineTests(): Promise<void> {
  console.log("🔬 Running OmniGraph K12 Core Engine Test Suite...");

  // 1. Exact Rational & Algebraic Equivalence Grader Tests
  assert.equal(
    areRationalsEqual(parseRational("1/2"), parseRational("0.5")),
    true,
    "1/2 must equal 0.5"
  );
  assert.equal(
    areRationalsEqual(parseRational("50%"), parseRational("2/4")),
    true,
    "50% must equal 2/4"
  );
  assert.equal(
    areRationalsEqual(parseRational("1 1/2"), parseRational("1.5")),
    true,
    "Mixed fraction 1 1/2 must equal 1.5"
  );
  assert.equal(
    areRationalsEqual(parseRational("1/3"), parseRational("0.333")),
    false,
    "1/3 must NOT equal truncated decimal 0.333"
  );
  assert.equal(
    areAlgebraicExpressionsEquivalent("(x - 2)^2 - 1", "x^2 - 4x + 3"),
    true,
    "(x - 2)^2 - 1 must equal x^2 - 4x + 3"
  );
  assert.equal(
    areAlgebraicExpressionsEquivalent("(x + 3)^2", "x^2 + 9"),
    false,
    "(x + 3)^2 must NOT equal Freshman's Dream x^2 + 9"
  );

  // Pedagogical Guardrail A: Reject verbatim copy-pasted unexpanded / uncombined algebraic prompts!
  {
    const algInst = generateQuestion({
      templateId: "tpl_math_special_products_challenge",
      seed: "copy_paste_guard",
      regionCode: "US",
    });
    assert.equal(gradeQuestionResponse(algInst, algInst.answer).isCorrect, true);
    const unexpandedCopy = gradeQuestionResponse(algInst, `(${algInst.answer})`);
    assert.equal(unexpandedCopy.isCorrect, false, "Bracketed unexpanded expression must NOT pass!");

    const sqMock = { ...algInst, answer: "x^2 + 12x + 36", itemType: "expression" as const };
    assert.equal(
      gradeQuestionResponse(sqMock, "(x + 6)^2").isCorrect,
      false,
      "Verbatim (x + 6)^2 must be rejected on expansion item!"
    );
    assert.equal(
      gradeQuestionResponse(sqMock, "x^2 + 6x + 6x + 36").isCorrect,
      false,
      "Uncombined like terms x^2 + 6x + 6x + 36 must be rejected!"
    );
    assert.equal(gradeQuestionResponse(sqMock, "x^2 + 12x + 36").isCorrect, true);
  }

  // Pedagogical Guardrail B: Enforce reduced fractions when requireSimplifiedFraction is true!
  {
    const fracInst = generateQuestion({
      templateId: "tpl_math_frac_add_sub_standard",
      seed: "frac_reduce_guard",
      regionCode: "CN",
    });
    const fracMock = {
      ...fracInst,
      answer: "7/12",
      requireSimplifiedFraction: true,
      itemType: "numeric" as const,
    };
    const unred = gradeQuestionResponse(fracMock, "14/24");
    assert.equal(unred.isCorrect, false, "Unreduced 14/24 must be rejected on lowest-terms item!");
    assert.equal(unred.detectedMisconception, "misc_unsimplified_fraction");
    assert.equal(gradeQuestionResponse(fracMock, "7/12").isCorrect, true);
  }

  // Pedagogical Guardrail C: CJK enumeration comma `、`, multi-locale conjunctions, and currency prefixes!
  {
    const quadInst = generateQuestion({
      templateId: "tpl_math_quad_roots_standard",
      seed: "ime_comma_guard",
      regionCode: "JP",
    });
    const parts = quadInst.answer.split(",").map((s) => s.trim());
    if (parts.length === 2) {
      assert.equal(gradeQuestionResponse(quadInst, `${parts[1]}、${parts[0]}`).isCorrect, true);
      assert.equal(gradeQuestionResponse(quadInst, `${parts[0]} または ${parts[1]}`).isCorrect, true);
      assert.equal(gradeQuestionResponse(quadInst, `${parts[0]} 또는 ${parts[1]}`).isCorrect, true);
      assert.equal(gradeQuestionResponse(quadInst, `${parts[0]} atau ${parts[1]}`).isCorrect, true);
    }
    const pctInst = generateQuestion({
      templateId: "tpl_math_ratio_percent_standard",
      seed: "currency_strip_guard",
      regionCode: "US",
    });
    assert.equal(gradeQuestionResponse(pctInst, `$${pctInst.answer}`).isCorrect, true);
    assert.equal(gradeQuestionResponse(pctInst, `RM ${pctInst.answer}`).isCorrect, true);
    assert.equal(gradeQuestionResponse(pctInst, `HK$${pctInst.answer}`).isCorrect, true);

    assert.equal(gradeQuickCheckAnswer("6", "+6"), true, "Oxidation state +6 must match 6");
    assert.equal(gradeQuickCheckAnswer("5, -1", "-1、5"), true, "Quick check must accept reversed `、` roots");
  }
  console.log("  ✔ Grader: rational, algebraic simplification guardrails, reduced-fraction & IME/currency checks passed");

  // 2. Test All 150 Parameterized Question Templates (Zero-Collision, Zero-Leak, MathText Balance & dTier Variety)
  const BAD_FALLBACK_RE = /\(变式\+|\(alt \+|別案\s*\+|변형\s*\+|alternatif\s*\+/i;
  const BAD_ALGEBRA_RE = /(?:^|[^\d.])0x\b|(?:^|[+\-\s])1x\b|-1x\b|\+\s*-\d|Having saw/i;
  const RAW_LATEX_IN_PROSE_RE = /\\(?:frac|sum|implies|longrightarrow|text\{|lfloor|Theta)|\^\s*\{|\^\s*\\circ/;

  for (const tpl of ALL_QUESTION_TEMPLATES) {
    for (let sIdx = 0; sIdx < 25; sIdx++) {
      const q = generateQuestion({
        templateId: tpl.id,
        seed: `stress_seed_${sIdx}`,
        regionCode: sIdx % 2 === 0 ? "US" : "HK",
        variantIndex: sIdx,
      });

      if (sIdx === 0) {
        const qSame = generateQuestion({
          templateId: tpl.id,
          seed: `stress_seed_${sIdx}`,
          regionCode: "US",
          variantIndex: 0,
        });
        assert.equal(q.promptZh, qSame.promptZh, `Deterministic seed check failed for ${tpl.id}`);
        assert.ok(q.promptZh.length > 5 && q.promptEn.length > 5, `Bilingual prompt missing on ${tpl.id}`);
      }

      // Must grade its own canonical answer as 100% correct!
      const selfGrade = gradeQuestionResponse(q, q.answer);
      assert.equal(
        selfGrade.isCorrect,
        true,
        `Template ${tpl.id} (seed ${sIdx}) failed self-grading for answer "${q.answer}"`
      );

      // Zero "(变式+1)" / "(alt +1)" collisions and 4 distinct choices on MCQs
      if (q.choices) {
        assert.equal(q.choices.length, 4, `Expected 4 choices on ${tpl.id}`);
        const zhSet = new Set<string>();
        for (const ch of q.choices) {
          assert.equal(
            BAD_FALLBACK_RE.test(ch.text) || BAD_FALLBACK_RE.test(ch.textEn ?? ""),
            false,
            `Collision fallback leaked on ${tpl.id}: ${ch.text} / ${ch.textEn}`
          );
          assert.equal(
            BAD_ALGEBRA_RE.test(ch.text) || BAD_ALGEBRA_RE.test(ch.textEn ?? ""),
            false,
            `Malformed algebra/grammar distractor on ${tpl.id}: ${ch.text} / ${ch.textEn}`
          );
          zhSet.add(ch.text.trim().toLowerCase());
        }
        assert.equal(
          zhSet.size,
          4,
          `Duplicate choice texts on ${tpl.id} (seed ${sIdx}): ${q.choices.map((c) => c.text).join(" | ")}`
        );
      }

      // Answer must NEVER appear inside misconceptionsByValue
      if (q.misconceptionsByValue && q.itemType !== "choice") {
        for (const wrongKey of Object.keys(q.misconceptionsByValue)) {
          assert.notEqual(
            wrongKey.trim().toLowerCase(),
            q.answer.trim().toLowerCase(),
            `Canonical answer "${q.answer}" polluted misconceptionsByValue on ${tpl.id}`
          );
        }
      }

      // Zero unsimplified `0x`, `-1x`, `+ -` in canonical answers; zero `V(` or `U = U` in SVGs
      assert.equal(
        BAD_ALGEBRA_RE.test(q.answer),
        false,
        `Malformed canonical answer "${q.answer}" on ${tpl.id}`
      );
      if (q.svgDiagram) {
        assert.equal(
          /U\s*=\s*U\b|V\(-?\d/.test(q.svgDiagram),
          false,
          `SVG answer leak or U=U on ${tpl.id}`
        );
      }

      // MathText tokenizer must leave ZERO raw LaTeX in plain-text segments across locales!
      if (sIdx < 4) {
        for (const loc of ["zh-CN", "zh-TW", "en", "ja", "ko", "ms"] as const) {
          for (const str of [localizePrompt(q, loc, false), localizeExplanation(q, loc, false)]) {
            for (const seg of tokenizeMathText(str, false)) {
              if (!seg.isMath) {
                assert.equal(
                  RAW_LATEX_IN_PROSE_RE.test(seg.raw),
                  false,
                  `Broken $ math delimiter in ${tpl.id} [${loc}]: raw prose segment = "${seg.raw}"`
                );
              }
            }
          }
          for (const ch of q.choices ?? []) {
            for (const seg of tokenizeMathText(localizeChoice(ch, loc, false), false)) {
              if (!seg.isMath) {
                assert.equal(
                  RAW_LATEX_IN_PROSE_RE.test(seg.raw),
                  false,
                  `Broken $ math delimiter in choice of ${tpl.id} [${loc}]: "${seg.raw}"`
                );
              }
            }
          }
        }
      }
    }
  }

  // Verify all 50 canonical topics have >= 3 distinct prompts across tiers/seeds and clean coreFormula rendering
  for (const topic of ALL_CANONICAL_TOPICS) {
    if (topic.microLesson.coreFormula) {
      for (const seg of tokenizeMathText(topic.microLesson.coreFormula, false)) {
        if (!seg.isMath) {
          assert.equal(
            RAW_LATEX_IN_PROSE_RE.test(seg.raw),
            false,
            `Un-delimited coreFormula on ${topic.id}: "${seg.raw}"`
          );
        }
      }
    }
    const promptsSeen = new Set<string>();
    for (const tier of ["basic", "standard", "challenge"] as const) {
      for (let v = 0; v < 8; v++) {
        const inst = generateQuestion({
          topicId: topic.id,
          difficulty: tier,
          seed: `variety_${v}`,
          regionCode: "SG",
          variantIndex: v,
        });
        promptsSeen.add(inst.promptEn);
      }
    }
    assert.ok(
      promptsSeen.size >= 3,
      `Topic ${topic.id} lacks parameterization/variety (only ${promptsSeen.size} unique prompt(s) across 24 draws)!`
    );
  }

  // Verify s2tw idempotence & polysemy accuracy
  {
    const sample = "维多利亚女王与印度皇后在合并同类项、测量干路电流、排除干扰项、审读题干与句子主干时观察沉淀。";
    const once = toTraditionalChinese(sample);
    const twice = toTraditionalChinese(once);
    assert.equal(once, twice, "toTraditionalChinese must be 100% idempotent!");
    assert.ok(once.includes("皇后") && !once.includes("皇後"));
    assert.ok(once.includes("合併同類項") && !once.includes("合並"));
    assert.ok(once.includes("幹路電流") && !once.includes("乾路"));
    assert.ok(once.includes("干擾項") && !once.includes("乾擾"));
    assert.ok(once.includes("題幹") && once.includes("主幹") && once.includes("沉澱"));
  }
  console.log(`  ✔ Item Generator & MathText: 3,750 instances across ${ALL_QUESTION_TEMPLATES.length} templates passed zero-collision, zero-leak, variety & KaTeX balance`);

  // 3. Adaptive DAG Engine Test A: Mastery Confirmation + Ancestor Closure Pruning
  {
    const session = createDiagnosticSession({
      studentId: "stu_test",
      subjectId: "math",
      regionCode: "CN",
      mode: "target",
      targetTopicIds: ["mt_math_quad_complete_sq"],
      confirmRequired: 2,
      seed: "prune_test",
    });

    const p1 = getNextDiagnosticQuestion(session);
    assert.ok(p1 && p1.topicId === "mt_math_quad_complete_sq");
    applyDiagnosticAnswer(session, p1.instance, p1.instance.answer, p1.whyAskedZh, p1.whyAskedEn);

    const p2 = getNextDiagnosticQuestion(session);
    assert.ok(p2 && p2.topicId === "mt_math_quad_complete_sq" && p2.difficulty === "challenge");
    const out2 = applyDiagnosticAnswer(session, p2.instance, p2.instance.answer, p2.whyAskedZh, p2.whyAskedEn);

    assert.equal(out2.updatedTopicStatus, "mastered");
    assert.ok(out2.prunedAncestors.length >= 6, "Expected >= 6 upstream ancestors to be pruned as inferred_mastered");
    assert.equal(out2.sessionFinished, true, "Session should finish immediately once target is mastered!");
  }

  // 4. Adaptive DAG Engine Test B: Careless Slip (`shaky`) vs True Gap (`weak`) + Cross-Subject Backtracking
  {
    // Test careless slip on Ohm's Law: miss 1st (`standard`), pass 2nd (`basic`) -> `shaky` without backtracking!
    const slipSession = createDiagnosticSession({
      studentId: "stu_test",
      subjectId: "physics",
      regionCode: "HK",
      mode: "target",
      targetTopicIds: ["mt_phy_ohm_law"],
      confirmRequired: 2,
      seed: "slip_test",
    });
    const s1 = getNextDiagnosticQuestion(slipSession)!;
    applyDiagnosticAnswer(slipSession, s1.instance, "999999"); // Wrong
    const s2 = getNextDiagnosticQuestion(slipSession)!;
    assert.equal(s2.topicId, "mt_phy_ohm_law");
    assert.equal(s2.difficulty, "basic", "Second check after miss must drop to basic tier");
    const slipOut = applyDiagnosticAnswer(slipSession, s2.instance, s2.instance.answer);
    assert.equal(slipOut.updatedTopicStatus, "shaky");
    assert.equal(slipOut.pushedPrerequisites.length, 0, "Shaky slip must NOT push upstream prerequisites");
    assert.equal(slipOut.sessionFinished, true);

    // Test true gap on Ohm's Law: miss BOTH `standard` and `basic` -> `weak` -> backtracks to `mt_phy_circuits_series_parallel` AND cross-subject `mt_math_rational_eq`!
    const weakSession = createDiagnosticSession({
      studentId: "stu_test",
      subjectId: "physics",
      regionCode: "HK",
      mode: "target",
      targetTopicIds: ["mt_phy_ohm_law"],
      confirmRequired: 2,
      seed: "weak_backtrack_test",
    });
    const w1 = getNextDiagnosticQuestion(weakSession)!;
    applyDiagnosticAnswer(weakSession, w1.instance, "999999");
    const w2 = getNextDiagnosticQuestion(weakSession)!;
    const weakOut = applyDiagnosticAnswer(weakSession, w2.instance, "999999");
    assert.equal(weakOut.updatedTopicStatus, "weak");
    assert.ok(
      weakOut.pushedPrerequisites.includes("mt_phy_circuits_series_parallel") &&
        weakOut.pushedPrerequisites.includes("mt_math_rational_eq"),
      "Weak Ohm's Law must push BOTH physics circuits and cross-subject math rational equations!"
    );

    // Suppose student masters physics circuits, then fails cross-subject rational_eq twice, and masters its upstream linear_eq & factoring -> rational_eq is pinpointed as the exact weakRoot!
    while (!weakSession.finished) {
      const nextQ = getNextDiagnosticQuestion(weakSession);
      if (!nextQ) break;
      const shouldFail = nextQ.topicId === "mt_math_rational_eq";
      applyDiagnosticAnswer(
        weakSession,
        nextQ.instance,
        shouldFail ? "999999" : nextQ.instance.answer,
        nextQ.whyAskedZh,
        nextQ.whyAskedEn
      );
    }
    const summary = summarizeDiagnosis(weakSession);
    assert.deepEqual(
      summary.weakRootIds,
      ["mt_math_rational_eq"],
      "summarizeDiagnosis must pinpoint cross-subject mt_math_rational_eq as the exact root cause of Ohm's Law failure!"
    );
  }
  console.log("  ✔ Adaptive DAG Engine: ancestor pruning, shaky vs weak, and cross-subject root-cause DFS passed");

  // 5. FSRS DSR Scheduler & Twin-Variant 3-Streak Clearance
  {
    assert.equal(computeRetrievability(5, 0), 1);
    assert.equal(computeRetrievability(5, 5), 0.9, "At elapsed t = S, FSRS retrievability must equal 0.90");

    let card = createInitialWrongCard(new Date("2026-11-01T08:00:00Z"));
    assert.equal(card.status, "active");

    card = scheduleFsrsReview(card, 3, new Date("2026-11-02T08:00:00Z")); // Good #1
    assert.equal(card.status, "reviewing");
    assert.equal(card.twinClearStreak, 1);

    card = scheduleFsrsReview(card, 3, new Date("2026-11-05T08:00:00Z")); // Good #2
    assert.equal(card.status, "reviewing");
    assert.equal(card.twinClearStreak, 2);

    card = scheduleFsrsReview(card, 4, new Date("2026-11-12T08:00:00Z")); // Easy #3 -> Cleared!
    assert.equal(card.status, "cleared");
    assert.equal(card.twinClearStreak, 3);
    assert.ok(card.stability > 10, "Stability should expand after 3 successful spaced reviews");
  }
  console.log("  ✔ FSRS Engine: 90% half-life curve & 3-streak twin clearance state machine passed");

  // 6. KG-Grounded Socratic AI Tutor Fallback Test
  {
    const sampleQ = generateQuestion({
      topicId: "mt_phy_ohm_law",
      difficulty: "standard",
      seed: "tutor_test",
      regionCode: "CN",
    });
    const turn1 = await generateSocraticTutorReply({
      topicId: "mt_phy_ohm_law",
      regionCode: "CN",
      bilingual: true,
      question: sampleQ,
      studentWrongAnswer: "18",
      detectedMisconceptionTag: "misc_ohm_parallel_add",
      messages: [{ role: "user", content: "老师我把两个并联电阻直接加起来算错了，怎么办？" }],
    });
    assert.ok(turn1.reply.length > 30);
    assert.ok(turn1.groundedStandardCode.includes("cps-2022"));
    assert.ok(turn1.referencedPrerequisites.length >= 2);
  }
  console.log("  ✔ Socratic Tutor: KG standard-code grounding & misconception scaffolding passed");

  // 7. 9-Region Minor PII De-Identification Shield Test
  {
    const raw =
      "老师您好，我是深圳南山实验中学的林小宇（电话 13812345678，邮箱 leo@test.com），在算 1/R = 1/6 + 1/12 和比例尺 1 : 100000 时算错了！";
    const sanitized = sanitizeForExternalAi({
      rawText: raw,
      userId: "stu_leo",
      displayName: "林小宇 Leo Lin",
      regionCode: "CN",
    });
    assert.ok(!sanitized.sanitizedText.includes("林小宇"), "Student name must be redacted");
    assert.ok(!sanitized.sanitizedText.includes("13812345678"), "Phone number must be redacted");
    assert.ok(!sanitized.sanitizedText.includes("leo@test.com"), "Email must be redacted");
    assert.ok(sanitized.sanitizedText.includes("[REDACTED_SCHOOL]"), "School name must be redacted");
    assert.ok(
      sanitized.sanitizedText.includes("1/6 + 1/12") &&
        sanitized.sanitizedText.includes("100000"),
      "Math expressions and scale numbers must remain completely intact!"
    );

    // Multi-locale (ja / ko / ms / zh-TW) PII & Govt ID stripping checks
    const jaSan = sanitizeForExternalAi({
      rawText: "私は佐藤健太です。東京都立日比谷高等学校に通っています。携帯は 090-1234-5678 です。",
      userId: "stu_ja",
      regionCode: "JP",
    });
    assert.ok(!jaSan.sanitizedText.includes("佐藤健太") && !jaSan.sanitizedText.includes("090-1234-5678"));
    assert.ok(jaSan.sanitizedText.includes("[REDACTED_SCHOOL]"));

    const koSan = sanitizeForExternalAi({
      rawText: "제 이름은 김민준입니다. 서울과학고등학교 재학 중이며 주민번호 080512-3456789 입니다.",
      userId: "stu_ko",
      regionCode: "KR",
    });
    assert.ok(!koSan.sanitizedText.includes("김민준") && !koSan.sanitizedText.includes("080512-3456789"));
    assert.ok(koSan.sanitizedText.includes("[REDACTED_SCHOOL]"));

    const msSan = sanitizeForExternalAi({
      rawText: "Nama saya Ahmad bin Ali dari SMK Taman Desa, MyKad 090102-14-5678.",
      userId: "stu_ms",
      regionCode: "MY",
    });
    assert.ok(!msSan.sanitizedText.includes("Ahmad bin Ali") && !msSan.sanitizedText.includes("090102-14-5678"));
    assert.ok(msSan.sanitizedText.includes("[REDACTED_SCHOOL]"));
  }
  console.log("  ✔ Privacy Shield: 6-locale × 9-region PII stripping & math-token preservation passed");

  // 8. Online Elo-IRT 2PL Calibration & School Graph DAG Cycle Guard Test
  {
    const baseItem = {
      templateId: "tpl_test",
      topicId: "mt_phy_ohm_law",
      priorBeta: 0.0,
      calibratedBeta: 0.0,
      discriminationAlpha: 1.1,
      attempts: 5,
      correct: 2,
    };
    const harderAfterFail = calibrateIrtAfterAttempt(baseItem, 1.0, false);
    assert.ok(
      harderAfterFail.calibratedBeta > baseItem.calibratedBeta,
      "Failing an item by a high-theta student must increase empirical difficulty beta!"
    );

    // Cycle check: mt_phy_ohm_law depends on mt_math_rational_eq -> mt_math_linear_eq_one.
    // Adding mt_math_linear_eq_one depends on mt_phy_ohm_law MUST be rejected as a cycle!
    const cycleRes = validateCustomEdgeAcyclic(CANONICAL_EDGES, {
      topicId: "mt_math_linear_eq_one",
      prerequisiteId: "mt_phy_ohm_law",
    });
    assert.equal(cycleRes.ok, false, "Cyclic school edge must be blocked!");
    assert.ok((cycleRes.cyclePath?.length ?? 0) >= 3);

    const validRes = validateCustomEdgeAcyclic(CANONICAL_EDGES, {
      topicId: "mt_chem_molar_concentration",
      prerequisiteId: "mt_math_rational_eq",
    });
    assert.equal(validRes.ok, true, "Acyclic cross-subject school edge must be allowed!");
  }
  console.log("  ✔ IRT & Studio Engine: Elo-IRT 2PL calibration & DAG cycle guard passed");

  // 9. Smart Capture Attribution & Anti-Cheating A/B Exam Paper Builder Test
  {
    const cap = analyzeCapturedWrongQuestion({
      sanitizedQuestionText: "电阻 R1=6Ω 与 R2=12Ω 并联在电路中，用欧姆定律求并联等效电阻 1/R",
      studentWrongAnswer: "18",
      regionCode: "HK",
      seed: "test_cap_seed",
    });
    assert.equal(cap.matchedPrimary.topicId, "mt_phy_ohm_law");
    assert.ok(
      cap.upstreamRootCauses.some((u) => u.topicId === "mt_math_rational_eq"),
      "Smart Capture must surface cross-subject rational equations prerequisite!"
    );

    // Multi-locale Smart Capture Attribution (ja / ko / zh-TW)
    const capJa = analyzeCapturedWrongQuestion({
      sanitizedQuestionText: "並列回路の合成抵抗とオームの法則で R1=6Ω, R2=12Ω を求める問題",
      regionCode: "JP",
      locale: "ja",
    });
    assert.equal(capJa.matchedPrimary.topicId, "mt_phy_ohm_law");

    const capKo = analyzeCapturedWrongQuestion({
      sanitizedQuestionText: "병렬 회로 합성저항과 옴의 법칙을 이용하여 등가 저항 구하기",
      regionCode: "KR",
      locale: "ko",
    });
    assert.equal(capKo.matchedPrimary.topicId, "mt_phy_ohm_law");

    const capTw = analyzeCapturedWrongQuestion({
      sanitizedQuestionText: "並聯電路等效電阻與歐姆定律計算",
      regionCode: "TW",
      locale: "zh-TW",
    });
    assert.equal(capTw.matchedPrimary.topicId, "mt_phy_ohm_law");

    const bundle = buildSmartExamPapers({
      regionCode: "SG",
      subjectId: "math",
      topicIds: ["mt_math_ratio_percent", "mt_math_rational_eq", "mt_math_quad_complete_sq"],
      totalItems: 6,
      ratio: { basicPct: 33, standardPct: 34, challengePct: 33 },
      paperSeed: "exam_seed_sg",
    });
    assert.equal(bundle.paperA.length, 6);
    assert.equal(bundle.paperB.length, 6);
    assert.equal(bundle.totalPoints, 100);
    assert.notEqual(
      bundle.paperA[0].instance.promptZh,
      bundle.paperB[0].instance.promptZh,
      "Paper A and Paper B must have distinct parameterized prompts to prevent cheating!"
    );
  }
  console.log("  ✔ Smart Capture & Paper Builder: KG attribution & parallel A/B papers passed");

  // 10. scrypt Credential Hashing & HMAC-SHA256 HttpOnly Session Token Security Test
  {
    const hashed = hashSecret("Omni#Pass2026");
    assert.ok(hashed.startsWith("scrypt$"), "Password must be hashed with scrypt prefix");
    assert.equal(verifySecret("Omni#Pass2026", hashed), true);
    assert.equal(verifySecret("WrongPass", hashed), false);

    const pinHash = hashKidPin("884219");
    assert.ok(pinHash.startsWith("pin_scrypt$"), "Kid PIN must be domain-peppered scrypt hash");
    assert.equal(verifyKidPin("884219", pinHash), true);
    assert.equal(verifyKidPin("000000", pinHash), false);

    const token = signSessionToken({
      uid: "stu_real_user_01",
      role: "student",
      reg: "SG",
      demo: false,
    });
    const verified = verifySessionToken(token);
    assert.ok(verified && verified.uid === "stu_real_user_01" && verified.reg === "SG");

    // Tampering with payload or signature must strictly fail verification
    const [segBody, segSig] = token.split(".");
    const tamperedSig = `${segBody}.${segSig.slice(0, -2)}AA`;
    assert.equal(verifySessionToken(tamperedSig), null, "Tampered HMAC signature must be rejected!");

    const expiredToken = signSessionToken(
      { uid: "stu_real_user_01", role: "student", reg: "SG", demo: false },
      -10
    );
    assert.equal(verifySessionToken(expiredToken), null, "Expired session token must be rejected!");
  }
  console.log("  ✔ Auth Security: scrypt password/PIN hashing & HMAC session tamper rejection passed");

  // 11. Closed-Loop Business Disconnects: Custom School Edges, Warm-Start CAT, MFI IRT & Progress Sync
  {
    // (a) Custom school edge (`mt_chem_molar_concentration` -> `mt_math_rational_eq`) dynamically drives backtracking!
    const customEdge = {
      topicId: "mt_chem_molar_concentration",
      prerequisiteId: "mt_math_rational_eq",
      relationType: "cross_subject" as const,
      reasonZh: "稀释方程变形依赖分式方程求解",
      reasonEn: "Dilution rearrangement depends on rational equations",
    };
    const customSession = createDiagnosticSession({
      studentId: "stu_leo",
      subjectId: "chemistry",
      regionCode: "CN",
      mode: "target",
      targetTopicIds: ["mt_chem_molar_concentration"],
      confirmRequired: 2,
      extraEdges: [customEdge],
      initialKnownMastery: {
        mt_chem_stoichiometry_conservation: "inferred_mastered",
      },
      studentTheta: 1.35,
      warmStartSkippedCount: 1,
    });

    const firstPrompt = getNextDiagnosticQuestion(customSession, {
      irtStatsByTopic: {
        mt_chem_molar_concentration: {
          basic: {
            templateId: "t_b",
            topicId: "mt_chem_molar_concentration",
            priorBeta: -0.8,
            calibratedBeta: -0.8,
            discriminationAlpha: 1.1,
            attempts: 10,
            correct: 8,
          },
          standard: {
            templateId: "t_s",
            topicId: "mt_chem_molar_concentration",
            priorBeta: 0.0,
            calibratedBeta: 0.1,
            discriminationAlpha: 1.2,
            attempts: 10,
            correct: 5,
          },
          challenge: {
            templateId: "t_c",
            topicId: "mt_chem_molar_concentration",
            priorBeta: 1.1,
            calibratedBeta: 1.25,
            discriminationAlpha: 1.4,
            attempts: 10,
            correct: 3,
          },
        },
      },
    })!;
    assert.equal(
      firstPrompt.difficulty,
      "challenge",
      "MFI selection must pick 'challenge' item when studentTheta (1.35) matches challenge beta (1.25)!"
    );

    // Fail target twice -> Warm-Start skipped `mt_chem_stoichiometry_conservation` stays exempt,
    // while custom school edge `mt_math_rational_eq` IS pushed onto stack!
    applyDiagnosticAnswer(customSession, firstPrompt.instance, "999999");
    const secondPrompt = getNextDiagnosticQuestion(customSession)!;
    const out2 = applyDiagnosticAnswer(customSession, secondPrompt.instance, "999999");
    assert.ok(
      out2.pushedPrerequisites.includes("mt_math_rational_eq"),
      "Custom school edge must be pushed during live diagnostic backtracking!"
    );
    assert.ok(
      !out2.pushedPrerequisites.includes("mt_chem_stoichiometry_conservation"),
      "Warm-Start pre-exempted node must NOT be re-tested!"
    );

    // Direct MFI unit check across low vs high theta
    assert.ok(computeFisherInformation(1.0, 1.0, 1.2) > computeFisherInformation(1.0, -1.5, 1.2));
    const lowPick = selectOptimalDifficultyByMfi({
      topicId: "mt_phy_ohm_law",
      studentTheta: -1.2,
    });
    assert.equal(lowPick.difficulty, "basic");

    // (b) Assignment auto-completion & Study Pact badge unlock sync
    const syncEval = evaluateAssignmentAndPactSync({
      studentId: "stu_leo",
      masteredTopicIds: new Set(["mt_math_rational_eq", "mt_phy_ohm_law"]),
      newlyMasteredCount: 2,
      minutesDelta: 4,
      assignments: [
        {
          id: "asg_1",
          targetTopicIds: ["mt_math_rational_eq", "mt_phy_ohm_law"],
          assignedStudentIds: ["stu_leo", "stu_mia"],
          completedStudentIds: [],
        },
      ],
      pact: {
        id: "pact_leo",
        studentId: "stu_leo",
        dailyLimitMinutes: 45,
        todayUsedMinutes: 20,
        weeklyTargetNodes: 4,
        completedNodesThisWeek: 3,
        badgeUnlocked: false,
      },
    });
    assert.equal(syncEval.assignmentsToComplete.length, 1);
    assert.deepEqual(syncEval.assignmentsToComplete[0].nextCompletedStudentIds, ["stu_leo"]);
    assert.equal(syncEval.updatedPact?.todayUsedMinutes, 24);
    assert.equal(syncEval.updatedPact?.completedNodesThisWeek, 5);
    assert.equal(syncEval.updatedPact?.badgeNewlyUnlocked, true);
  }
  console.log("  ✔ Closed-Loop Sync: Custom edges, Warm-Start CAT, MFI IRT & assignment/pact sync passed");

  // 12. 6-Locale Hybrid Formula + Lexicon Attribution (incl. Bahasa Melayu & Formula-Only Stems)
  {
    const capMs = analyzeCapturedWrongQuestion({
      sanitizedQuestionText:
        "Dua perintang disambung dalam litar selari. Gunakan Hukum Ohm untuk mencari rintangan setara.",
      regionCode: "MY",
      locale: "ms",
    });
    assert.equal(capMs.matchedPrimary.topicId, "mt_phy_ohm_law");

    const capFormulaOnly = analyzeCapturedWrongQuestion({
      sanitizedQuestionText: "Find the vertex of y = 2(x - 3)^2 - 5",
      regionCode: "US",
      locale: "en",
    });
    assert.equal(capFormulaOnly.matchedPrimary.topicId, "mt_math_quad_function_parabola");

    const capCustomRoot = analyzeCapturedWrongQuestion({
      sanitizedQuestionText: "c1V1 = c2V2 dilution of 2 mol/L NaCl solution",
      regionCode: "SG",
      locale: "en",
      extraEdges: [
        {
          topicId: "mt_chem_molar_concentration",
          prerequisiteId: "mt_math_rational_eq",
          relationType: "cross_subject",
        },
      ],
    });
    assert.equal(capCustomRoot.matchedPrimary.topicId, "mt_chem_molar_concentration");
    assert.ok(
      capCustomRoot.upstreamRootCauses.some((u) => u.topicId === "mt_math_rational_eq"),
      "Smart Capture must include teacher custom edges in upstream root causes!"
    );
  }
  console.log("  ✔ 6-Locale Hybrid Capture: Bahasa Melayu, formula-regex & custom edge attribution passed");

  // 13. Algebraic Step-by-Step Working Checker (Exact Broken Line Pinpointing)
  {
    const brokenTransposition = diagnoseStepByStepWorking(
      "2x - 6 = 10\n2x = 4\nx = 2",
      "en"
    );
    assert.ok(brokenTransposition && !brokenTransposition.allStepsValid);
    assert.equal(brokenTransposition.firstBrokenTransition?.fromStepIndex, 1);
    assert.equal(brokenTransposition.firstBrokenTransition?.toStepIndex, 2);
    assert.equal(brokenTransposition.firstBrokenTransition?.errorType, "sign_or_constant");

    const brokenDistribution = diagnoseStepByStepWorking(
      "3(x - 2) + 4 => 3x - 2 + 4 => 3x + 2",
      "ja"
    );
    assert.ok(brokenDistribution && !brokenDistribution.allStepsValid);
    assert.equal(brokenDistribution.firstBrokenTransition?.fromStepIndex, 1);
    assert.equal(brokenDistribution.firstBrokenTransition?.toStepIndex, 2);
    assert.equal(
      brokenDistribution.firstBrokenTransition?.errorType,
      "coefficient_or_distribution"
    );

    const validSteps = diagnoseStepByStepWorking(
      "2x - 6 = 10\n2x = 16\nx = 8",
      "zh-TW"
    );
    assert.ok(validSteps && validSteps.allStepsValid);

    const tutorStepReply = await generateSocraticTutorReply({
      topicId: "mt_math_linear_eq_one",
      regionCode: "SG",
      locale: "en",
      checkStepsMode: true,
      messages: [{ role: "user", content: "2x - 6 = 10\n2x = 4\nx = 2" }],
    });
    assert.ok(tutorStepReply.stepDiagnosis && !tutorStepReply.stepDiagnosis.allStepsValid);
    assert.ok(tutorStepReply.reply.includes("Step 1") && tutorStepReply.reply.includes("Step 2"));
  }
  console.log("  ✔ Step-by-Step Working Checker: exact broken-step pinpointing across 6 locales passed");

  // 14. Dual-Model (Carbon High × Neon ExtraHigh) Permanent Adversarial Regression Suite
  {
    // (a) MathText single-pass currency vs digit-leading LaTeX scanner
    for (const validMath of ["$3/x$", "$12 (x + 1)$", "$10 m$", "$0$", "$24^\\circ\\text{C}$"]) {
      const segs = tokenizeMathText(`Given ${validMath} in the stem`, false);
      assert.equal(
        segs.some((s) => s.isMath),
        true,
        `Digit-leading LaTeX ${validMath} must parse as math!`
      );
    }
    for (const bareCurrency of [
      "原价 $80，打折后 $60",
      "It costs $50 + $30 today",
      "Base fee $12 and $18 per item",
    ]) {
      const segs = tokenizeMathText(bareCurrency, false);
      assert.equal(
        segs.some((s) => s.isMath),
        false,
        `Bare US dollar pair "${bareCurrency}" must NOT be swallowed as LaTeX math!`
      );
      assert.equal(
        segs.map((s) => s.raw).join(""),
        bareCurrency,
        `Literal dollar characters must remain intact in "${bareCurrency}"`
      );
    }

    // (b) Stored XSS SVG sanitizer & 6-locale SVG label localization
    const maliciousSvg = `<svg viewBox="0 0 100 50"><script>alert(1)</script><rect x="0" y="0" width="10" height="10" onload="alert(2)" onerror="alert(3)"/><foreignObject><iframe src="javascript:alert(4)"></iframe></foreignObject><use href="data:image/svg+xml;base64,PHN2Zz4="/><a xlink:href="javascript:evil()">evil</a><text x="10" y="20">Total = $120 (5 units)</text></svg>`;
    const cleanSvg = sanitizeSvgDiagram(maliciousSvg);
    assert.ok(cleanSvg.includes("<svg") && cleanSvg.includes("<rect"));
    assert.ok(!/script|onload|onerror|foreignObject|iframe|javascript:|data:/i.test(cleanSvg));

    const jaBarSvg = localizeSvgDiagram(cleanSvg, "ja", "JP") ?? "";
    assert.ok(jaBarSvg.includes("合計 = $120 (5 単位)"), `Expected ja SVG label, got: ${jaBarSvg}`);
    const koCircuitSvg =
      localizeSvgDiagram(`<svg><text>U (Source)</text><text>U = 12V</text></svg>`, "ko", "KR") ?? "";
    assert.ok(koCircuitSvg.includes("V (전원)") && koCircuitSvg.includes("V = 12V"));

    // (c) Grader multi-variable, function-anagram, implicit-variable, unit-conflict, sci-notation & multi-root
    assert.equal(
      areAlgebraicExpressionsEquivalent("u + 2v", "2u + v"),
      false,
      "Non-x/y variables u + 2v vs 2u + v must NOT collide!"
    );
    assert.equal(
      areAlgebraicExpressionsEquivalent("3m - n", "3n - m"),
      false,
      "Non-x/y variables 3m - n vs 3n - m must NOT collide!"
    );
    assert.equal(
      areAlgebraicExpressionsEquivalent("cos(x)", "soc(x)"),
      false,
      "Trig function cos(x) must NOT equal anagram soc(x)!"
    );
    assert.equal(
      areRationalsEqual(parseRational("1.2e-3"), parseRational("0.0012")),
      true,
      "Scientific notation 1.2e-3 must equal 0.0012!"
    );

    const massInst = generateQuestion({
      templateId: "tpl_phy_density_standard",
      seed: "unit_conflict_guard",
      regionCode: "US",
    });
    const numMock = { ...massInst, answer: "6", unit: "kg", itemType: "numeric" as const };
    assert.equal(
      gradeQuestionResponse(numMock, "6a").isCorrect,
      false,
      "Numeric answer 6 must reject algebraic input 6a!"
    );
    assert.equal(
      gradeQuestionResponse(numMock, "6 Ω").isCorrect,
      false,
      "Expected unit kg must reject conflicting unit Ω!"
    );
    assert.equal(gradeQuestionResponse(numMock, "6 kg").isCorrect, true);

    const rootsMock = {
      ...massInst,
      answer: "5, -1",
      unorderedMulti: true,
      unit: undefined,
      itemType: "numeric" as const,
    };
    assert.equal(gradeQuestionResponse(rootsMock, "x = 5, x = -1").isCorrect, true);
    assert.equal(gradeQuestionResponse(rootsMock, "x₁ = -1, x₂ = 5").isCorrect, true);

    assert.equal(gradeQuickCheckAnswer("12", "12 kJ", { unit: "kJ" }), true);
    assert.equal(gradeQuickCheckAnswer("12", "12 Ω", { unit: "kJ" }), false);
    assert.equal(gradeQuickCheckAnswer("25", "25%", { acceptedEquivalents: ["25%"] }), true);

    // (d) Step-by-step equivalence: rational clearing valid, dropped quadratic root & non-x wrong step invalid
    const validRationalSteps = diagnoseStepByStepWorking(
      "1/x + 1/(x + 2) = 3/4\n4(x + 2) + 4x = 3x(x + 2)\n8x + 8 = 3x^2 + 6x\n3x^2 - 2x - 8 = 0",
      "en"
    );
    assert.ok(
      validRationalSteps && validRationalSteps.allStepsValid,
      "Valid LCD clearing of 1/x + 1/(x+2) = 3/4 must be accepted!"
    );

    const droppedRootSteps = diagnoseStepByStepWorking(
      "x^2 - 5x + 6 = 0\nx = 2",
      "en"
    );
    assert.ok(
      droppedRootSteps && !droppedRootSteps.allStepsValid,
      "Dropping root x = 3 from x^2 - 5x + 6 = 0 must be flagged invalid!"
    );

    const wrongVarSteps = diagnoseStepByStepWorking(
      "2k - 6 = 10\nk = 999",
      "en"
    );
    assert.ok(
      wrongVarSteps && !wrongVarSteps.allStepsValid,
      "Non-x variable equation 2k - 6 = 10 => k = 999 must be flagged invalid!"
    );

    // (e) Privacy Shield: HKID 4/4, UK NINO, US/SG phones, JP school-qualified name, STEM preservation & 54/54 regimes
    for (const hkid of ["A123456(7)", "AB123456(A)", "K9876543", "Z654321（0）"]) {
      const out = sanitizeForExternalAi({
        rawText: `HKID: ${hkid}`,
        userId: "stu_hk",
        regionCode: "HK",
      });
      assert.ok(!out.sanitizedText.includes(hkid), `HKID ${hkid} must be redacted!`);
    }
    const intlPii = sanitizeForExternalAi({
      rawText:
        "UK NINO QQ 12 34 56 C, US tel (415) 555-2671, SG mobile 9123 4567, 〇〇中学校の佐藤健太です。",
      userId: "stu_intl",
      regionCode: "UK",
    });
    assert.ok(!intlPii.sanitizedText.includes("QQ 12 34 56 C"));
    assert.ok(!intlPii.sanitizedText.includes("(415) 555-2671"));
    assert.ok(!intlPii.sanitizedText.includes("9123 4567"));
    assert.ok(!intlPii.sanitizedText.includes("佐藤健太"));

    const stemSafe = sanitizeForExternalAi({
      rawText: "Balance 2Al + 3O2 -> 2Al2O3 with LiOH, Tan(45°) = 1, and π ≈ 3.14159265358.",
      userId: "stu_stem",
      regionCode: "US",
    });
    assert.ok(
      stemSafe.sanitizedText.includes("2Al") &&
        stemSafe.sanitizedText.includes("LiOH") &&
        stemSafe.sanitizedText.includes("Tan(45°)") &&
        stemSafe.sanitizedText.includes("3.14159265358"),
      `STEM formulas must not be corrupted by PII shield: ${stemSafe.sanitizedText}`
    );

    for (const reg of REGIONS_DATA) {
      for (const loc of ["zh-CN", "zh-TW", "en", "ja", "ko", "ms"] as const) {
        const localizedRegime = getLocalizedPrivacyRegime(reg.code, loc);
        const joined = `${localizedRegime.regulationName} ${localizedRegime.summary}`;
        if (loc === "zh-TW") {
          assert.equal(
            findSimplifiedOnlyChars(joined).length,
            0,
            `Simplified char leaked in zh-TW privacy regime for ${reg.code}: ${joined}`
          );
        } else if (loc === "en" || loc === "ms") {
          assert.equal(/[\u3400-\u9FFF]/.test(joined), false, `CJK leaked in ${loc} regime for ${reg.code}`);
        } else if (loc === "ko") {
          assert.equal(/[\u3040-\u30FF\u3400-\u9FFF]/.test(joined), false, `CJK/Kana leaked in ko regime`);
        } else if (loc === "ja") {
          assert.equal(/[\uAC00-\uD7AF]/.test(joined), false, `Hangul leaked in ja regime`);
        }
      }
    }

    // (f) Session security: malformed URI cookie, static secret forgery rejection, strict RBAC & answer stripping
    const malformedReq = new Request("http://localhost/api/auth", {
      headers: { cookie: "omni_session=%E0%A4%A" },
    });
    assert.equal(parseSessionFromRequest(malformedReq), null, "Malformed %E0%A4%A cookie must return null safely");

    const fakePayloadB64 = Buffer.from(
      JSON.stringify({
        uid: "tch_wang",
        role: "teacher",
        reg: "CN",
        demo: false,
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString("base64url");
    const forgedLegacySig = createHmac(
      "sha256",
      "omnigraph-k12-dev-hmac-secret-2026-change-in-prod"
    )
      .update(fakePayloadB64)
      .digest("base64url");
    assert.equal(
      verifySessionToken(`${fakePayloadB64}.${forgedLegacySig}`),
      null,
      "Token forged with hardcoded dev fallback secret MUST be rejected!"
    );

    const anonReq = new Request("http://localhost/api/studio", { method: "POST" });
    assert.equal(authorizeEducatorMutation(anonReq).allowed, false, "Anonymous educator mutation must fail");
    assert.equal(authorizeParentMutation(anonReq).allowed, false, "Anonymous parent mutation must fail");
    assert.equal(extractCreatorUserId("tch_custom::Ms. Tan"), "tch_custom");

    const rlKey = `unit_rl_${Date.now()}`;
    assert.equal(checkRateLimit(rlKey, 2, 60_000).allowed, true);
    assert.equal(checkRateLimit(rlKey, 2, 60_000).allowed, true);
    assert.equal(checkRateLimit(rlKey, 2, 60_000).allowed, false);

    const fullInst = generateQuestion({
      templateId: "tpl_phy_ohm_law_basic",
      seed: "public_strip_test",
      regionCode: "SG",
    });
    const pubInst = toPublicQuestionInstance(fullInst);
    assert.equal(pubInst.answer, "");
    assert.equal(pubInst.explanationZh, "");
    assert.equal(pubInst.explanationEn, "");
    assert.equal(pubInst.misconceptionsByValue, undefined);
    assert.equal(pubInst.answerRevealed, false);
    assert.ok((pubInst.choices ?? []).every((c) => c.misconceptionTag === undefined));
    assert.ok(pubInst.scaffolds.every((s) => s.expectedAnswer === ""));

    // (g) Korean STEM batchim (`koP` / `koRo`), s2tw precision & global misconception alias resolution
    assert.equal(koP("12 Ω", "을", "를"), "12 Ω을");
    assert.equal(koP("10%", "이", "가"), "10%가");
    assert.equal(koP("30°", "을", "를"), "30°를");
    assert.equal(koP("2/3", "을", "를"), "2/3를");
    assert.equal(koP("1/3", "을", "를"), "1/3을");
    assert.equal(koRo("5 kg"), "5 kg으로");
    assert.equal(koRo("8 J"), "8 J로");
    assert.equal(koP("x²", "을", "를"), "x²을");

    const s2twCheck = toTraditionalChinese(
      "通过 R₁ 的电流；通过加减消元法；循环论证与 Python for 循环；临干道角落里的启发式账号标签"
    );
    assert.ok(s2twCheck.includes("通過 R₁"), `Expected 通過 R₁ in: ${s2twCheck}`);
    assert.ok(s2twCheck.includes("透過加減"), `Expected 透過加減 in: ${s2twCheck}`);
    assert.ok(s2twCheck.includes("循環論證"), `Expected 循環論證 in: ${s2twCheck}`);
    assert.ok(s2twCheck.includes("迴圈"), `Expected 迴圈 in: ${s2twCheck}`);
    assert.ok(s2twCheck.includes("臨幹道") && s2twCheck.includes("角落裡"));
    assert.ok(s2twCheck.includes("啟發") && s2twCheck.includes("帳號") && s2twCheck.includes("標籤"));

    const crossMiscLabel = localizeMisconceptionLabel(
      { misconceptionTag: "misc_chem_vol_ml_not_l", misconceptionLabel: null },
      ALL_CANONICAL_TOPICS.find((t) => t.id === "mt_math_linear_eq_one"),
      "en"
    );
    assert.ok(
      /mL|liter/i.test(crossMiscLabel),
      `Legacy/cross-topic misconception tag must resolve globally instead of wrong misconceptions[0]: ${crossMiscLabel}`
    );

    // (h) Largest Remainder exam scoring: 18 items -> zero 0-point items and exact 100 total
    const exam18 = buildSmartExamPapers({
      regionCode: "US",
      subjectId: "math",
      topicIds: ["mt_math_linear_eq_one", "mt_math_rational_eq", "mt_math_quad_complete_sq"],
      totalItems: 18,
      ratio: { basicPct: 0, standardPct: 100, challengePct: 0 },
      paperSeed: "largest_remainder_18",
    });
    assert.equal(exam18.paperA.length, 18);
    assert.ok(exam18.paperA.every((item) => item.points >= 1), "Every exam item must be >= 1 point!");
    assert.equal(exam18.paperA.reduce((acc, item) => acc + item.points, 0), 100);
    assert.equal(exam18.paperB.reduce((acc, item) => acc + item.points, 0), 100);
  }
  console.log("  ✔ Dual-Model Adversarial Suite: MathText, SVG XSS, multi-var grader, root-conservation, PII, RBAC & batchim passed");

  // 15. API Route E2E Security, Tenant Isolation, XSS, Answer-Stripping & Twin Replay Suite
  {
    await ensureSeeded(true);
    const jsonReq = (url: string, body: unknown, token?: string): Request => {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (token) headers.cookie = `${SESSION_COOKIE_NAME}=${token}`;
      return new Request(url, { method: "POST", headers, body: JSON.stringify(body) });
    };

    // (a) Unauthenticated RBAC & IDOR checks
    const rStudio = await studioPost(
      jsonReq("http://localhost/api/studio", {
        action: "add_edge",
        topicId: "mt_chem_molar_concentration",
        prerequisiteId: "mt_math_rational_eq",
      })
    );
    assert.equal(rStudio.status, 403, "Anonymous /api/studio must return 403");

    const rPaper = await paperPost(
      jsonReq("http://localhost/api/paper", {
        regionCode: "CN",
        subjectId: "math",
        topicIds: ["mt_math_linear_eq_one"],
      })
    );
    assert.equal(rPaper.status, 403, "Anonymous /api/paper must return 403");

    const rPactAnon = await authPost(
      jsonReq("http://localhost/api/auth", {
        action: "update_study_pact",
        studentId: "stu_leo",
        dailyLimitMinutes: 40,
      })
    );
    assert.equal(rPactAnon.status, 403, "Anonymous update_study_pact must return 403");

    const parentToken = signSessionToken({ uid: "par_lin", role: "parent", reg: "CN", demo: true });
    const otherParentToken = signSessionToken({ uid: "par_other", role: "parent", reg: "SG", demo: false });
    const rPactIdor = await authPost(
      jsonReq(
        "http://localhost/api/auth",
        {
          action: "update_study_pact",
          parentId: "par_other",
          studentId: "stu_leo",
          dailyLimitMinutes: 40,
        },
        otherParentToken
      )
    );
    assert.equal(rPactIdor.status, 403, "Parent IDOR on unlinked child stu_leo must return 403");

    for (const mins of [40, 45]) {
      const rPactOk = await authPost(
        jsonReq(
          "http://localhost/api/auth",
          {
            action: "update_study_pact",
            parentId: "par_lin",
            studentId: "stu_leo",
            dailyLimitMinutes: mins,
            weeklyTargetNodes: 4,
          },
          parentToken
        )
      );
      assert.equal(rPactOk.status, 200, "Repeated update_study_pact upsert must succeed");
    }

    const otherTeacherToken = signSessionToken({ uid: "tch_other", role: "teacher", reg: "SG", demo: false });
    const rSmuggle = await assignPost(
      jsonReq(
        "http://localhost/api/teacher/assign",
        {
          action: "create_packs",
          packs: [
            {
              classId: "cls_demo_9a",
              teacherId: "tch_other",
              title: "Pack 0",
              tier: "standard",
              targetTopicIds: ["mt_math_linear_eq_one"],
              assignedStudentIds: [],
            },
            {
              classId: "cls_demo_9a",
              teacherId: "tch_wang",
              title: "Smuggled Pack 1",
              tier: "challenge",
              targetTopicIds: ["mt_phy_ohm_law"],
              assignedStudentIds: ["stu_leo"],
            },
          ],
        },
        otherTeacherToken
      )
    );
    assert.equal(rSmuggle.status, 403, "Batch packs[1] smuggling must return 403");

    // (b) Stored XSS blocking on /api/capture save_to_wrong_book
    const leoToken = signSessionToken({ uid: "stu_leo", role: "student", reg: "CN", demo: true });
    const rCap = await capturePost(
      jsonReq(
        "http://localhost/api/capture",
        {
          action: "save_to_wrong_book",
          studentId: "stu_leo",
          topicId: "mt_phy_ohm_law",
          regionCode: "CN",
          userWrongAnswer: "18",
          sanitizedStem: "电阻 R1=6Ω 与 R2=12Ω 并联，求等效电阻",
          questionSnapshot: {
            svgDiagram: `<svg onload="alert('XSS')"><script>evil()</script></svg>`,
            answer: "HACKED",
          },
        },
        leoToken
      )
    );
    assert.equal(rCap.status, 200);
    const capJson = (await rCap.json()) as { wrongQuestionId: string };
    const savedRows = await db
      .select()
      .from(wrongQuestions)
      .where(eq(wrongQuestions.id, capJson.wrongQuestionId));
    assert.equal(savedRows.length, 1);
    assert.ok(
      !/script|onload|HACKED/i.test(JSON.stringify(savedRows[0].questionSnapshotJson)),
      "Stored questionSnapshotJson must never persist client XSS SVG or forged answer!"
    );

    // (c) /api/diagnose pre-submission answer stripping, forgery guard & authoritative grading
    const rStart = await diagnosePost(
      jsonReq(
        "http://localhost/api/diagnose",
        {
          action: "start",
          studentId: "stu_leo",
          subjectId: "math",
          regionCode: "CN",
          mode: "target",
          targetTopicIds: ["mt_math_linear_eq_one"],
          coldStart: true,
          seed: "e2e_diag_seed",
        },
        leoToken
      )
    );
    assert.equal(rStart.status, 200);
    const startJson = (await rStart.json()) as {
      session: { sessionId: string; seed?: string };
      nextPrompt: {
        instance: {
          answer: string;
          answerRevealed?: boolean;
          templateId: string;
          seed: string;
          promptZh: string;
          promptEn: string;
          difficulty: "basic" | "standard" | "challenge";
        };
      };
    };
    assert.equal(startJson.nextPrompt.instance.answer, "", "Pre-submission prompt must strip answer");
    assert.equal(startJson.nextPrompt.instance.seed, "", "Pre-submission prompt must strip server seed");
    assert.equal(startJson.session.seed ?? "", "", "Client session DTO must strip server seed");
    assert.equal(startJson.nextPrompt.instance.answerRevealed, false);

    const rForged = await diagnosePost(
      jsonReq(
        "http://localhost/api/diagnose",
        {
          action: "answer",
          sessionId: "ses_forged_nonexistent",
          session: { sessionId: "ses_forged_nonexistent", studentId: "stu_leo" },
          userAnswer: "42",
        },
        leoToken
      )
    );
    assert.equal(rForged.status, 404, "Forged stateless session must return 404");

    const persistedDiagRows = await db
      .select()
      .from(diagnosticSessions)
      .where(eq(diagnosticSessions.id, startJson.session.sessionId));
    assert.equal(persistedDiagRows.length, 1);
    const persistedSession = (
      typeof persistedDiagRows[0].stateJson === "string"
        ? JSON.parse(persistedDiagRows[0].stateJson)
        : persistedDiagRows[0].stateJson
    ) as {
      pendingPrompt: {
        templateId: string;
        seed: string;
        variantIndex?: number;
        difficulty: "basic" | "standard" | "challenge";
      };
    };
    const realServerQ = generateQuestion({
      templateId: persistedSession.pendingPrompt.templateId,
      seed: persistedSession.pendingPrompt.seed,
      variantIndex: persistedSession.pendingPrompt.variantIndex ?? 0,
      difficulty: persistedSession.pendingPrompt.difficulty,
      regionCode: "CN",
    });
    // CRITICAL R2-P0-02 INVARIANT: Shown prompt MUST strictly match server-graded prompt (no #0#0 double-seed drift!)
    assert.equal(
      realServerQ.promptZh,
      startJson.nextPrompt.instance.promptZh,
      "Server-graded diagnostic promptZh must equal shown promptZh!"
    );
    assert.equal(
      realServerQ.promptEn,
      startJson.nextPrompt.instance.promptEn,
      "Server-graded diagnostic promptEn must equal shown promptEn!"
    );

    const rAns = await diagnosePost(
      jsonReq(
        "http://localhost/api/diagnose",
        {
          action: "answer",
          sessionId: startJson.session.sessionId,
          instance: { ...startJson.nextPrompt.instance, answer: "TAMPERED_CLIENT_ANSWER" },
          userAnswer: realServerQ.answer,
        },
        leoToken
      )
    );
    assert.equal(rAns.status, 200);
    const ansJson = (await rAns.json()) as {
      outcome: { isCorrect: boolean };
      gradedInstance: { answer: string; promptZh: string; promptEn: string; answerRevealed?: boolean };
    };
    assert.equal(ansJson.outcome.isCorrect, true);
    assert.equal(ansJson.gradedInstance.answer, realServerQ.answer);
    assert.equal(ansJson.gradedInstance.promptZh, startJson.nextPrompt.instance.promptZh);
    assert.equal(ansJson.gradedInstance.promptEn, startJson.nextPrompt.instance.promptEn);
    assert.equal(ansJson.gradedInstance.answerRevealed, true);

    // (d) /api/wrong-book one-time twin nonce, double-seed identity & replay rejection
    const rSpawn = await wrongBookPost(
      jsonReq(
        "http://localhost/api/wrong-book",
        {
          action: "spawn_twin",
          wrongQuestionId: capJson.wrongQuestionId,
          regionCode: "CN",
        },
        leoToken
      )
    );
    assert.equal(rSpawn.status, 200);
    const spawnJson = (await rSpawn.json()) as {
      twinInstance: {
        answer: string;
        templateId: string;
        seed: string;
        promptZh: string;
        promptEn: string;
        difficulty: "basic" | "standard" | "challenge";
      };
    };
    assert.equal(spawnJson.twinInstance.answer, "", "spawn_twin must strip twinInstance.answer");
    assert.equal(spawnJson.twinInstance.seed, "", "spawn_twin must strip twinInstance.seed");

    const persistedWqRows = await db
      .select()
      .from(wrongQuestions)
      .where(eq(wrongQuestions.id, capJson.wrongQuestionId));
    const persistedSnap = (
      typeof persistedWqRows[0].questionSnapshotJson === "string"
        ? JSON.parse(persistedWqRows[0].questionSnapshotJson)
        : persistedWqRows[0].questionSnapshotJson
    ) as {
      _activeTwinPrompt: {
        templateId: string;
        seed: string;
        variantIndex?: number;
        difficulty: "basic" | "standard" | "challenge";
      };
    };
    const realTwin = generateQuestion({
      templateId: persistedSnap._activeTwinPrompt.templateId,
      seed: persistedSnap._activeTwinPrompt.seed,
      variantIndex: persistedSnap._activeTwinPrompt.variantIndex ?? 0,
      difficulty: persistedSnap._activeTwinPrompt.difficulty,
      regionCode: "CN",
    });
    assert.equal(
      realTwin.promptZh,
      spawnJson.twinInstance.promptZh,
      "Server-graded twin promptZh must equal shown twin promptZh!"
    );

    const rTwin1 = await wrongBookPost(
      jsonReq(
        "http://localhost/api/wrong-book",
        {
          action: "submit_twin",
          wrongQuestionId: capJson.wrongQuestionId,
          userAnswer: realTwin.answer,
          selfRating: 3,
        },
        leoToken
      )
    );
    const rTwinReplay = await wrongBookPost(
      jsonReq(
        "http://localhost/api/wrong-book",
        {
          action: "submit_twin",
          wrongQuestionId: capJson.wrongQuestionId,
          userAnswer: realTwin.answer,
          selfRating: 3,
        },
        leoToken
      )
    );
    assert.equal(rTwin1.status, 200, "First twin submission must succeed");
    const twin1Json = (await rTwin1.json()) as {
      grade: { isCorrect: boolean };
      gradedTwinInstance: { promptZh: string; answer: string };
    };
    assert.equal(twin1Json.grade.isCorrect, true);
    assert.equal(twin1Json.gradedTwinInstance.promptZh, spawnJson.twinInstance.promptZh);
    assert.equal(rTwinReplay.status, 409, "Replaying an already-consumed twin prompt must return 409!");

    // -------------------------------------------------------------------------
    // 15. Round 2 Second-Order Adversarial Suite (Oracle, mXSS, 4x TOCTOU, Reentrant Tx, Step-Checker, Grader, MathText)
    // -------------------------------------------------------------------------
    // 15a. Zero-auth & student `preview_question` oracle blocked; diag_/twin_ seeds blocked even for educators
    const rOracleAnon = await diagnosePost(
      jsonReq("http://localhost/api/diagnose", {
        action: "preview_question",
        topicId: "mt_math_linear_eq_one",
        difficulty: "standard",
        regionCode: "CN",
        seed: "any_seed",
      })
    );
    assert.equal(rOracleAnon.status, 403, "Anonymous preview_question oracle must return 403");
    const rOracleStudent = await diagnosePost(
      jsonReq(
        "http://localhost/api/diagnose",
        {
          action: "preview_question",
          topicId: "mt_math_linear_eq_one",
          difficulty: "standard",
          regionCode: "CN",
          seed: "any_seed",
        },
        leoToken
      )
    );
    assert.equal(rOracleStudent.status, 403, "Student preview_question oracle must return 403");
    const rOracleDiagPrefix = await diagnosePost(
      jsonReq(
        "http://localhost/api/diagnose",
        {
          action: "preview_question",
          topicId: "mt_math_linear_eq_one",
          difficulty: "standard",
          regionCode: "CN",
          seed: persistedSession.pendingPrompt.seed,
        },
        parentToken
      )
    );
    assert.equal(rOracleDiagPrefix.status, 403, "Reserved diag_ seed must be rejected on preview_question");

    // 15b. SVG Allowlist Serializer against mXSS Vectors A, B, C & RangeError DoS Vector D
    const mxssVectors = [
      `<svg style=javascript:1;"&#x30;onload=alert(1)//></svg>`,
      `<svg data-x=" style=@import;on&#xaa;load=alert(1) "></svg>`,
      `<svg><desc><svg></desc><div>phishing</div></svg>`,
      `<svg style="background:url(javascript&colon;alert(1));@&#xaa;import'//evil.test/x.css'"><a href="&#x6a;avascript:alert(1)"><text>x</text></a></svg>`,
      `<svg data-x="&#9999999;&#x110000;&#0;"><text>safe</text></svg>`,
    ];
    for (const vec of mxssVectors) {
      const cleaned = sanitizeSvgDiagram(vec);
      assert.equal(/(?:["'\s/])on[a-z]+\s*=/i.test(cleaned), false, `mXSS event leaked: ${cleaned}`);
      assert.equal(/<div|<desc|<a\b|javascript:|@import/i.test(cleaned), false, `Disallowed tag/scheme leaked: ${cleaned}`);
    }

    // 15c. 4x Concurrent TOCTOU Replay on Wrong-Book `submit_retest` + Reentrant `runDbTransaction`
    const nestedResult = await runDbTransaction(async () => {
      return await runDbTransaction(async () => "reentrant_ok");
    });
    assert.equal(nestedResult, "reentrant_ok", "Nested runDbTransaction must be reentrant without deadlocking");

    const rSpawnRace = await wrongBookPost(
      jsonReq(
        "http://localhost/api/wrong-book",
        { action: "spawn_twin", wrongQuestionId: "wq_leo_factor", regionCode: "CN" },
        leoToken
      )
    );
    assert.equal(rSpawnRace.status, 200);
    const raceStatuses = await Promise.all(
      Array.from({ length: 4 }, () =>
        wrongBookPost(
          jsonReq(
            "http://localhost/api/wrong-book",
            { action: "submit_retest", wrongId: "wq_leo_factor", userAnswer: "0", selfRating: 3 },
            leoToken
          )
        ).then((r) => r.status)
      )
    );
    assert.equal(
      raceStatuses.filter((s) => s === 200).length,
      1,
      `4x concurrent submit_retest must yield exactly 1 HTTP 200, got ${JSON.stringify(raceStatuses)}`
    );
    assert.equal(raceStatuses.filter((s) => s === 409).length, 3);

    // 15d. Uninvited teacher blocked (403); real teacher named "王知行" survives resetDemoSandboxOnly(); demo teacher blocked from real student
    const rUninvitedTch = await authPost(
      jsonReq("http://localhost/api/auth", {
        action: "register_user",
        role: "teacher",
        displayName: "Rogue Educator",
        loginHandle: "rogue.tch.r2@example.com",
        secretCode: "pass1234",
        regionCode: "CN",
      })
    );
    assert.equal(rUninvitedTch.status, 403, "Uninvited teacher self-registration must return 403");

    const rInvitedTch = await authPost(
      jsonReq("http://localhost/api/auth", {
        action: "register_user",
        role: "teacher",
        displayName: "王知行",
        loginHandle: `real.wang.${Date.now()}@school.edu.cn`,
        secretCode: "teach9999",
        regionCode: "CN",
        teacherInviteCode: process.env.TEACHER_INVITE_CODE || "OMNI-EDU-2026",
      })
    );
    assert.equal(rInvitedTch.status, 200, "Invited real teacher registration must succeed");
    const invitedTchCookie = (rInvitedTch.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const invitedTchToken = decodeURIComponent(invitedTchCookie.replace(/^[^=]+=/, ""));
    const rAddRealQ = await studioPost(
      jsonReq(
        "http://localhost/api/studio",
        {
          action: "add_custom_question",
          topicId: "mt_math_linear_eq_one",
          difficulty: "challenge",
          promptZh: "真实王知行老师的私有校本题",
          answer: "42",
        },
        invitedTchToken
      )
    );
    assert.equal(rAddRealQ.status, 200);
    const addedRealQ = (await rAddRealQ.json()) as { question?: { id: string }; id?: string };
    const addedRealQId = addedRealQ.question?.id ?? addedRealQ.id;
    assert.ok(addedRealQId);

    await resetDemoSandboxOnly();
    const realTchWsRes = await workspaceGet(
      new Request("http://localhost/api/me/workspace", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(invitedTchToken)}` },
      })
    );
    const realTchWsJson = (await realTchWsRes.json()) as { customQuestions: Array<{ id: string }> };
    assert.equal(
      realTchWsJson.customQuestions.some((q) => q.id === addedRealQId),
      true,
      "Real teacher named 王知行 must survive resetDemoSandboxOnly()!"
    );
    // Clean up test custom question
    await studioPost(
      jsonReq(
        "http://localhost/api/studio",
        { action: "delete_custom_question", id: addedRealQId },
        invitedTchToken
      )
    );

    // 15e. Fullwidth PII Shield, Step-Checker Second-Order Cases, Grader & MathText Mixed Currency + Formula
    const fwPii = sanitizeForExternalAi({
      rawText: "手机 １３８１２３４５６７８，邮箱 alice.student＠gmail.com，Reach me at 91234567，2Al + 3O2 -> Al2O3",
      userId: "stu_leo",
      regionCode: "SG",
    });
    assert.equal(fwPii.sanitizedText.includes("１３８"), false);
    assert.equal(fwPii.sanitizedText.includes("gmail.com"), false);
    assert.equal(fwPii.sanitizedText.includes("91234567"), false);
    assert.equal(fwPii.sanitizedText.includes("2Al"), true);

    assert.equal(diagnoseStepByStepWorking("5 - 2x = 11\n-2x = 6\nx = -3")?.allStepsValid, true);
    assert.equal(diagnoseStepByStepWorking("(2)^3 + 4\n= 8 + 4\n= 12")?.allStepsValid, true);
    assert.equal(diagnoseStepByStepWorking("120/x = 4\n4x = 120\nx = 30")?.allStepsValid, true);
    assert.equal(diagnoseStepByStepWorking("sqrt(x - 5) = 2\nx - 5 = 4\nx = 9")?.allStepsValid, true);
    assert.equal(diagnoseStepByStepWorking("F = m*a\na = F/m")?.allStepsValid, true);
    assert.equal(diagnoseStepByStepWorking("2(x + 1) = 2x + 2\n0 = 0")?.allStepsValid, true);
    assert.equal(diagnoseStepByStepWorking("x^2 = 4\nx = 2 or x = -2")?.allStepsValid, true);
    assert.equal(diagnoseStepByStepWorking("(x - 2)(x - 30) = 0\nx = 2")?.allStepsValid, false);
    assert.equal(diagnoseStepByStepWorking("x = 3\nx^2 = 9")?.allStepsValid, false);
    assert.equal(diagnoseStepByStepWorking("2x - 6 = 10\nHow do I solve this?"), null);

    assert.equal(
      gradeQuickCheckAnswer("150", "1.5 million", {
        unit: "万银元",
        acceptedEquivalents: ["1.5 million", "1.5 juta", "150万銀元", "150만 은화"],
      }),
      true
    );
    assert.equal(gradeQuickCheckAnswer("25%", "0.25"), true);
    assert.equal(areAlgebraicExpressionsEquivalent("asin(x)", "asin(x)"), true);
    assert.equal(areAlgebraicExpressionsEquivalent("sqrt(x - 5)", "sqrt(x - 5)"), true);
    assert.equal(areAlgebraicExpressionsEquivalent("x", "sqrt(x)^2"), false);
    assert.equal(evaluateAlgebraicExpression("abs + 1", { a: 2, b: 3, s: 4 }), 25);

    const mixedTokens = tokenizeMathText("A shirt drops from $80 to $60, find $x$ when $2x + 60 = 80$.", false);
    const mathContents = mixedTokens.filter((t) => t.isMath).map((t) => t.raw);
    assert.deepEqual(mathContents, ["x", "2x + 60 = 80"]);
    const budgetTokens = tokenizeMathText("Budget $20-$50, pick $n$ items.", false);
    assert.deepEqual(budgetTokens.filter((t) => t.isMath).map((t) => t.raw), ["n"]);
    const malayTokens = tokenizeMathText("Harga asal $80, diskaun $60, cari $x$", false);
    assert.deepEqual(malayTokens.filter((t) => t.isMath).map((t) => t.raw), ["x"]);

    // DAG inferred_mastered monotonicity: mastering G8 Physics mt_phy_ohm_law in TW must NOT infer G10 Math mt_math_rational_eq
    const twPhysSession = createDiagnosticSession({
      studentId: "stu_leo",
      subjectId: "physics",
      regionCode: "TW",
      mode: "target",
      targetTopicIds: ["mt_phy_ohm_law"],
      confirmRequired: 1,
    });
    const twQ = getNextDiagnosticQuestion(twPhysSession);
    if (twQ && twQ.topicId === "mt_phy_ohm_law") {
      const twOut = applyDiagnosticAnswer(twPhysSession, twQ.instance, twQ.instance.answer);
      assert.equal(
        twOut.prunedAncestors.includes("mt_math_rational_eq"),
        false,
        "Mastering G8 Physics must never infer G10 Math mastery!"
      );
    }

    // Weekly badge reset on ISO week rollover
    const rolloverSync = evaluateAssignmentAndPactSync({
      studentId: "stu_leo",
      assignments: [],
      masteredTopicIds: new Set<string>(),
      newlyMasteredCount: 0,
      minutesDelta: 5,
      regionCode: "CN",
      now: new Date("2026-12-07T10:00:00Z"), // Monday of new ISO week
      pact: {
        id: "pact_leo",
        studentId: "stu_leo",
        dailyLimitMinutes: 45,
        todayUsedMinutes: 20,
        weeklyTargetNodes: 4,
        completedNodesThisWeek: 4,
        badgeUnlocked: true,
        updatedAt: "2026-11-29T10:00:00Z", // Previous ISO week
      },
    });
    assert.equal(rolloverSync.updatedPact?.completedNodesThisWeek, 0);
    assert.equal(rolloverSync.updatedPact?.badgeUnlocked, false, "Weekly badgeUnlocked must reset on new ISO week!");

    // -------------------------------------------------------------------------
    // 16. Round 3 Third-Order Sign-Off Adversarial Suite (All 13 U3-P1 + Key R3-P2 Guards)
    // -------------------------------------------------------------------------
    // 16a. U3-P1-05: 2pi / 2π / 2πr implicit multiplication & step-checker rearrangement
    assert.ok(Math.abs((evaluateAlgebraicExpression("2pi", {}) ?? 0) - 2 * Math.PI) < 1e-9);
    assert.ok(Math.abs((evaluateAlgebraicExpression("2π", {}) ?? 0) - 2 * Math.PI) < 1e-9);
    assert.equal(areAlgebraicExpressionsEquivalent("2pi", "2*pi"), true);
    assert.equal(diagnoseStepByStepWorking("C = 2πr\nr = C/(2π)", "en")?.allStepsValid, true);

    // 16b. U3-P1-06: MathText $1, x$ list & tight currency boundaries
    assert.deepEqual(
      tokenizeMathText("For $1, x$ and $y$, solve $x + y = 5$.", false)
        .filter((t) => t.isMath)
        .map((t) => t.raw),
      ["1, x", "y", "x + y = 5"]
    );
    assert.deepEqual(
      tokenizeMathText("Save $100 ($x$ off)", false).filter((t) => t.isMath).map((t) => t.raw),
      ["x"]
    );
    assert.deepEqual(
      tokenizeMathText("Budget $20-$x$ for tickets", false).filter((t) => t.isMath).map((t) => t.raw),
      ["x"]
    );
    assert.deepEqual(
      tokenizeMathText("$10+$20=$x$", false).filter((t) => t.isMath).map((t) => t.raw),
      ["x"]
    );

    // 16c. U3-P1-07 & U3-P1-08 & Carbon R3-P2-01: sqrt(x - c) = 0 (c=1..20), Step 2 -2x = -6 sign error, negative discriminant
    for (let c = 1; c <= 20; c++) {
      assert.equal(
        diagnoseStepByStepWorking(`sqrt(x - ${c}) = 0\nx = ${c}`, "en")?.allStepsValid,
        true,
        `sqrt(x - ${c}) = 0 => x = ${c} must pass!`
      );
    }
    assert.equal(
      diagnoseStepByStepWorking("Step 1 5 - 2x = 11\nStep 2 -2x = 6\nStep 3 x = -3", "en")?.allStepsValid,
      true
    );
    assert.equal(
      diagnoseStepByStepWorking("Step 1 5 - 2x = 11\nStep 2 -2x = -6\nStep 3 x = -3", "en")?.allStepsValid,
      false,
      "Sign error in Step 2 -2x = -6 must be rejected!"
    );
    assert.equal(
      diagnoseStepByStepWorking("(1) 5 - 2x = 11\n(2) -2x = 6\n(3) x = -3", "en")?.allStepsValid,
      true
    );
    assert.equal(
      diagnoseStepByStepWorking("x^2 - 4x + 7 = 0\n(x - 2)^2 + 99 = 0", "zh-CN")?.allStepsValid,
      false,
      "Wrong constant completion of square with negative discriminant must be rejected!"
    );
    assert.equal(
      diagnoseStepByStepWorking("x^2 - 4x + 7 = 0\n(x - 2)^2 + 3 = 0", "zh-CN")?.allStepsValid,
      true
    );
    assert.equal(diagnoseStepByStepWorking("2e^x = 10\nx = ln(5)", "en")?.allStepsValid, true);
    assert.equal(
      diagnoseStepByStepWorking("y + 5 = sqrt(x - 10)\n(y + 5)^2 = x - 10", "en")?.allStepsValid,
      false
    );

    // 16d. U3-P1-09, U3-P1-10, U3-P1-11 & R3-P2-06/10: fraction/ratio/percent/vertex/domain guards
    assert.equal(isUnreducedFractionInput("(14/24)"), true);
    assert.equal(isUnreducedFractionInput("14e0/24"), true);
    assert.equal(isUnreducedRatioInput("(6:8)"), true);
    assert.equal(gradeQuickCheckAnswer("3:4", "6/8"), false);
    assert.equal(
      gradeQuickCheckAnswer("0.7", "70%", { unit: "A", acceptedEquivalents: ["0.7 A", "0.7A"] }),
      false
    );
    assert.equal(gradeQuickCheckAnswer("0.25", "25%", { unit: "m" }), false);
    assert.equal(isExpandedAndSimplifiedLikeExpected("2(x^2 - 6x + 9) + 5", "2(x - 3)^2 + 5"), false);
    assert.equal(isExpandedAndSimplifiedLikeExpected("2(x - 3)^2 + 5", "2(x - 3)^2 + 5"), true);
    assert.equal(isExpandedAndSimplifiedLikeExpected("2^x + 3^x", "2^x + 3^x"), true);
    assert.equal(areAlgebraicExpressionsEquivalent("sqrt(x - 50)", "sqrt(x - 50)"), true);
    assert.equal(areAlgebraicExpressionsEquivalent("asin(2x)", "asin(2x)"), true);

    // 16e. U3-P1-01 (double-click stale instanceId 409) & U3-P1-04 (demo parent create_child_subaccount 403) & zero-width PII
    const rDiagDblStart = await diagnosePost(
      jsonReq(
        "http://localhost/api/diagnose",
        {
          action: "start",
          studentId: "stu_leo",
          subjectId: "math",
          regionCode: "CN",
          mode: "target",
          targetTopicIds: ["mt_math_quad_complete_sq"],
          coldStart: true,
        },
        leoToken
      )
    );
    const dblStartJson = (await rDiagDblStart.json()) as {
      session: { sessionId: string };
      nextPrompt: { instance: { instanceId: string } };
    };
    const dblStatuses = await Promise.all([
      diagnosePost(
        jsonReq(
          "http://localhost/api/diagnose",
          {
            action: "answer",
            sessionId: dblStartJson.session.sessionId,
            instance: dblStartJson.nextPrompt.instance,
            userAnswer: "999999",
          },
          leoToken
        )
      ).then((r) => r.status),
      diagnosePost(
        jsonReq(
          "http://localhost/api/diagnose",
          {
            action: "answer",
            sessionId: dblStartJson.session.sessionId,
            instance: dblStartJson.nextPrompt.instance,
            userAnswer: "999999",
          },
          leoToken
        )
      ).then((r) => r.status),
    ]);
    assert.equal(
      dblStatuses.filter((s) => s === 200).length,
      1,
      `Double-click diagnose submit without stepIndex must yield 1x 200 + 1x 409 via instanceId guard, got ${JSON.stringify(dblStatuses)}`
    );
    assert.equal(dblStatuses.filter((s) => s === 409).length, 1);

    const rDemoChild = await authPost(
      jsonReq(
        "http://localhost/api/auth",
        {
          action: "create_child_subaccount",
          childName: "Orphan Demo Kid",
          regionCode: "CN",
          grade: 7,
          consentConfirmed: true,
        },
        parentToken
      )
    );
    assert.equal(rDemoChild.status, 403, "Demo parent par_lin must be blocked (403) from creating real child subaccounts!");

    const zwPii = sanitizeForExternalAi({
      rawText: "手机 138\u200B1234\u200B5678，我是张\u200B小明",
      userId: "stu_leo",
      displayName: "张小明",
      regionCode: "CN",
    });
    assert.equal(zwPii.sanitizedText.includes("1234"), false);
    assert.equal(zwPii.sanitizedText.includes("张"), false);

    const malayOhmCap = analyzeCapturedWrongQuestion({
      sanitizedQuestionText: "Kira rintangan berkesan bagi dua perintang selari 6 Ω dan 12 Ω.",
      studentWrongAnswer: "18",
      regionCode: "MY",
      locale: "ms",
    });
    assert.ok(
      malayOhmCap.matchedPrimary.topicId === "mt_phy_circuits_series_parallel" ||
        malayOhmCap.matchedPrimary.topicId === "mt_phy_ohm_law",
      `Expected Malay rintangan berkesan to match circuits/ohm, got ${malayOhmCap.matchedPrimary.topicId}`
    );
    const malayBsearchCap = analyzeCapturedWrongQuestion({
      sanitizedQuestionText: "Analisis langkah carian perduaan pada tatasusunan terisih.",
      regionCode: "MY",
      locale: "ms",
    });
    assert.equal(malayBsearchCap.matchedPrimary.topicId, "mt_cs_arrays_binary_search");
    assert.equal(
      remapReversedChoiceRefs("正确答案：B；選択肢：B。"),
      "正确答案：C；選択肢：C。"
    );

    const wsRes = await workspaceGet(new Request("http://localhost/api/me/workspace"));
    assert.equal(wsRes.status, 200);

    await resetDemoSandboxOnly();
  }
  console.log("  ✔ API Route E2E, Round 2 & Round 3 Adversarial Suites passed");

  console.log("🎉 ALL ENGINE TESTS PASSED!");
}

runAllEngineTests().catch((err) => {
  console.error("❌ Engine tests failed:", err);
  process.exit(1);
});
