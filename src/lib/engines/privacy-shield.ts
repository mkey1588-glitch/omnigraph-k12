import type { LocaleCode, RegionCode } from "@/types/taxonomy";
import { c, toTraditionalChinese, uiPick, type UiCopy } from "@/lib/i18n";

export interface PrivacyRegimeSpec {
  regionCode: RegionCode;
  regulationName: string;
  regulationNameEn: string;
  regulationNameCopy: UiCopy;
  minorConsentAge: number;
  summaryZh: string;
  summaryCopy: UiCopy;
}

export const PRIVACY_REGIMES: Record<RegionCode, PrivacyRegimeSpec> = {
  CN: {
    regionCode: "CN",
    regulationName: "中国《个人信息保护法》(PIPL) 未成年人专章与数据出境安全规范",
    regulationNameEn: "China PIPL (Minor Data Protection Provisions)",
    regulationNameCopy: c(
      "中国《个人信息保护法》(PIPL) 未成年人专章与数据出境安全规范",
      "China PIPL (Minor Data Protection Provisions)",
      "中国個人情報保護法（PIPL）未成年者保護規定・越境データ安全規範",
      "중국 개인정보보호법(PIPL) 미성년자 보호 규정 및 국외 이전 안전 규범",
      "Akta Perlindungan Maklumat Peribadi China (PIPL — Peruntukan Bawah Umur)",
      "中國《個人資訊保護法》(PIPL) 未成年人專章與資料出境安全規範"
    ),
    minorConsentAge: 14,
    summaryZh:
      "不满 14 周岁属敏感个人信息，须取得监护人明示同意，外部大模型调用强制剥离真实姓名、学校与证件号。",
    summaryCopy: c(
      "不满 14 周岁属敏感个人信息，须取得监护人明示同意，外部大模型调用强制剥离真实姓名、学校与证件号。",
      "Under-14 personal data requires explicit guardian consent; external AI calls strictly strip real names, schools, and IDs.",
      "14歳未満のデータは保護者の明示的同意が必須であり、外部AI呼び出し時に氏名・学校名・IDを自動削除します。",
      "만 14세 미만 아동 정보는 보호자 명시적 동의가 필요하며 외부 AI 호출 시 실명·학교·식별번호를 강제 마스킹합니다.",
      "Data bawah 14 tahun memerlukan kebenaran penjaga; panggilan AI luaran menanggalkan nama sebenar, sekolah dan ID.",
      "未滿 14 歲屬敏感個人資訊，須取得監護人明示同意，外部大模型呼叫強制剝離真實姓名、學校與證件號。"
    ),
  },
  HK: {
    regionCode: "HK",
    regulationName: "中国香港《个人资料（私隐）条例》(PDPO) 保障资料原则 DPP1/DPP3",
    regulationNameEn: "Hong Kong PDPO (DPP1 / DPP3 Minimization)",
    regulationNameCopy: c(
      "中国香港《个人资料（私隐）条例》(PDPO) 保障资料原则 DPP1/DPP3",
      "Hong Kong PDPO (DPP1 / DPP3 Minimization)",
      "香港個人データ（プライバシー）条例（PDPO）データ保護原則 DPP1/DPP3",
      "홍콩 개인자료(사생활) 조례(PDPO) 자료보장원칙 DPP1/DPP3",
      "Ordinan Data Peribadi (Privasi) Hong Kong (PDPO — Prinsip DPP1/DPP3)",
      "香港《個人資料（私隱）條例》(PDPO) 保障資料原則 DPP1/DPP3"
    ),
    minorConsentAge: 18,
    summaryZh:
      "遵循数据最小化原则，学童个人识别信息（HKID、就读学校、联络电话）在 AI 推理前执行不可逆匿名化。",
    summaryCopy: c(
      "遵循数据最小化原则，学童个人识别信息（HKID、就读学校、联络电话）在 AI 推理前执行不可逆匿名化。",
      "Enforces DPP data minimization: HKID, school names, and phone numbers undergo irreversible anonymization before AI inference.",
      "データ最小化原則に基づき、HKID・在籍校・電話番号はAI推論前に不可逆匿名化されます。",
      "데이터 최소화 원칙에 따라 HKID·재학교·연락처는 AI 추론 전 비가역 익명화됩니다.",
      "Mematuhi prinsip peminimuman data: HKID, nama sekolah dan nombor telefon dianonimkan sebelum inferens AI.",
      "遵循資料最小化原則，學童個人識別資訊（HKID、就讀學校、聯絡電話）在 AI 推理前執行不可逆匿名化。"
    ),
  },
  TW: {
    regionCode: "TW",
    regulationName: "中国台湾《个人资料保护法》(PDPA) 儿少数字隐私指引",
    regulationNameEn: "Taiwan PDPA (Youth Digital Privacy Guidelines)",
    regulationNameCopy: c(
      "中国台湾《个人资料保护法》(PDPA) 儿少数字隐私指引",
      "Taiwan PDPA (Youth Digital Privacy Guidelines)",
      "台湾個人資料保護法（PDPA）児童・青少年デジタルプライバシー指針",
      "대만 개인자료보호법(PDPA) 아동·청소년 디지털 프라이버시 지침",
      "Akta Perlindungan Data Peribadi Taiwan (PDPA — Garis Panduan Privasi Digital Belia)",
      "臺灣《個人資料保護法》(PDPA) 兒少數位隱私指引"
    ),
    minorConsentAge: 18,
    summaryZh: "严格分离学籍身份与学习行为特征，仅以去识别化代码进行诊断与错题解析。",
    summaryCopy: c(
      "严格分离学籍身份与学习行为特征，仅以去识别化代码进行诊断与错题解析。",
      "Strictly separates student identity from learning telemetry, running diagnostics solely via de-identified tokens.",
      "学籍情報と学習行動データを厳格に分離し、非識別化トークンのみで診断・誤答解析を行います。",
      "학적 신원과 학습 행동 데이터를 엄격히 분리하여 비식별 토큰으로만 진단 및 오답 분석을 수행합니다.",
      "Mengasingkan identiti pelajar daripada telemetri pembelajaran; diagnostik dijalankan hanya melalui token tanpa pengenalan.",
      "嚴格分離學籍身分與學習行為特徵，僅以去識別化代碼進行診斷與錯題解析。"
    ),
  },
  SG: {
    regionCode: "SG",
    regulationName: "新加坡《个人数据保护法》(SG PDPA) 儿童数据保护准则",
    regulationNameEn: "Singapore PDPA (Children's Data Guidelines)",
    regulationNameCopy: c(
      "新加坡《个人数据保护法》(SG PDPA) 儿童数据保护准则",
      "Singapore PDPA (Children's Data Guidelines)",
      "シンガポール個人データ保護法（SG PDPA）児童データ保護ガイドライン",
      "싱가포르 개인정보보호법(SG PDPA) 아동 데이터 보호 가이드라인",
      "Akta Perlindungan Data Peribadi Singapura (SG PDPA — Garis Panduan Data Kanak-kanak)",
      "新加坡《個人資料保護法》(SG PDPA) 兒童資料保護準則"
    ),
    minorConsentAge: 13,
    summaryZh:
      "对 13 岁以下儿童启用最高默认隐私保护，自动遮蔽 NRIC/FIN、学校与家庭联络信息。",
    summaryCopy: c(
      "对 13 岁以下儿童启用最高默认隐私保护，自动遮蔽 NRIC/FIN、学校与家庭联络信息。",
      "Enables high-privacy defaults for under-13 learners, automatically redacting NRIC/FIN, school names, and family contacts.",
      "13歳未満の児童に最高水準のデフォルトプライバシーを適用し、NRIC/FIN・学校名・連絡先を自動マスキングします。",
      "13세 미만 아동에게 최고 수준의 기본 프라이버시를 적용하며 NRIC/FIN·학교명·연락처를 자동 마스킹합니다.",
      "Mengaktifkan perlindungan privasi tertinggi bagi pelajar bawah 13 tahun serta menyembunyikan NRIC/FIN, sekolah dan kenalan.",
      "對 13 歲以下兒童啟用最高預設隱私保護，自動遮蔽 NRIC/FIN、學校與家庭聯絡資訊。"
    ),
  },
  MY: {
    regionCode: "MY",
    regulationName: "马来西亚《2010年个人数据保护法》(2024年修正案)",
    regulationNameEn: "Malaysia PDPA 2010 (2024 Amendment)",
    regulationNameCopy: c(
      "马来西亚《2010年个人数据保护法》(2024年修正案)",
      "Malaysia PDPA 2010 (2024 Amendment)",
      "マレーシア2010年個人データ保護法（PDPA 2024年改正法）",
      "말레이시아 2010년 개인정보보호법(PDPA 2024년 개정안)",
      "Akta Perlindungan Data Peribadi Malaysia 2010 (Pindaan 2024)",
      "馬來西亞《2010年個人資料保護法》(2024年修正案)"
    ),
    minorConsentAge: 18,
    summaryZh: "未成年学生数据须经父母验证授权（家长 PIN），外部服务仅接收脱敏学情向量。",
    summaryCopy: c(
      "未成年学生数据须经父母验证授权（家长 PIN），外部服务仅接收脱敏学情向量。",
      "Minor student records require parental PIN verification; external AI services receive only de-identified mastery vectors.",
      "未成年者のデータは保護者PIN承認を必須とし、外部AIには匿名化された習熟度ベクトルのみ送信します。",
      "미성년 학생 데이터는 학부모 PIN 인증이 필수이며 외부 서비스에는 비식별 성취도 벡터만 전달됩니다.",
      "Data pelajar bawah umur memerlukan pengesahan PIN ibu bapa; perkhidmatan AI luaran hanya menerima vektor tanpa PII.",
      "未成年學生資料須經父母驗證授權（家長 PIN），外部服務僅接收去識別化學情向量。"
    ),
  },
  JP: {
    regionCode: "JP",
    regulationName: "日本《个人信息保护法》(APPI) 未成年人监护同意规范",
    regulationNameEn: "Japan APPI (Minor Consent & AI Safeguards)",
    regulationNameCopy: c(
      "日本《个人信息保护法》(APPI) 未成年人监护同意规范",
      "Japan APPI (Minor Consent & AI Safeguards)",
      "日本・個人情報保護法（APPI）未成年者同意規定および生成AI安全指針",
      "일본 개인정보보호법(APPI) 미성년자 동의 규정 및 생성형 AI 안전 지침",
      "Akta Perlindungan Maklumat Peribadi Jepun (APPI — Perlindungan Bawah Umur)",
      "日本《個人資訊保護法》(APPI) 未成年人監護同意規範"
    ),
    minorConsentAge: 16,
    summaryZh: "16 岁以下需监护人同意，严禁将真实姓名、住所及学校名发送至外部生成式 AI 接口。",
    summaryCopy: c(
      "16 岁以下需监护人同意，严禁将真实姓名、住所及学校名发送至外部生成式 AI 接口。",
      "Requires guardian consent under age 16 and blocks real names, addresses, and school names from external generative AI APIs.",
      "16歳未満は保護者同意が必要であり、氏名・住所・学校名の外部生成AIへの送信を厳格に遮断します。",
      "만 16세 미만은 보호자 동의가 필요하며 실명·주소·학교명의 외부 생성형 AI 전송을 원천 차단합니다.",
      "Memerlukan kebenaran penjaga di bawah umur 16 tahun dan menyekat nama sebenar serta sekolah daripada API AI luaran.",
      "16 歲以下需監護人同意，嚴禁將真實姓名、住所及學校名傳送至外部生成式 AI 介面。"
    ),
  },
  KR: {
    regionCode: "KR",
    regulationName: "韩国《个人信息保护法》(PIPA) 未满14周岁儿童保护特例",
    regulationNameEn: "Korea PIPA (Under-14 Guardian Consent Rules)",
    regulationNameCopy: c(
      "韩国《个人信息保护法》(PIPA) 未满14周岁儿童保护特例",
      "Korea PIPA (Under-14 Guardian Consent Rules)",
      "韓国・個人情報保護法（PIPA）満14歳未満児童の法定代理人同意特例",
      "한국 개인정보 보호법(PIPA) 만 14세 미만 아동 법정대리인 동의 특례",
      "Akta Perlindungan Maklumat Peribadi Korea (PIPA — Peraturan Penjaga Bawah 14 Tahun)",
      "韓國《個人資訊保護法》(PIPA) 未滿14歲兒童保護特例"
    ),
    minorConsentAge: 14,
    summaryZh: "未满 14 周岁强制法定代理人同意（家庭 PIN 核验），全链路启用假名化脱敏处理。",
    summaryCopy: c(
      "未满 14 周岁强制法定代理人同意（家庭 PIN 核验），全链路启用假名化脱敏处理。",
      "Mandates legal-guardian consent for under-14 students (Family PIN) with end-to-end pseudonymization.",
      "14歳未満は法定代理人の同意（ファミリーPIN認証）を義務付け、全経路で仮名化処理を適用します。",
      "만 14세 미만 아동은 법정대리인 동의(가족 PIN 인증)가 필수이며 전 구간 가명처리가 적용됩니다.",
      "Mewajibkan kebenaran penjaga sah bagi pelajar bawah 14 tahun (PIN Keluarga) dengan penyamaran menyeluruh.",
      "未滿 14 歲強制法定代理人同意（家庭 PIN 核驗），全鏈路啟用假名化去識別處理。"
    ),
  },
  UK: {
    regionCode: "UK",
    regulationName: "英国《通用数据保护条例》(UK GDPR) 与《适龄设计规范》(AADC)",
    regulationNameEn: "UK GDPR & Children's Code (AADC)",
    regulationNameCopy: c(
      "英国《通用数据保护条例》(UK GDPR) 与《适龄设计规范》(AADC)",
      "UK GDPR & Age Appropriate Design Code (Children's Code / AADC)",
      "英国 GDPR および年齢適正デザインコード（児童コード / AADC）",
      "영국 GDPR 및 연령 적합 설계 규약(아동 코드 / AADC)",
      "UK GDPR & Kod Reka Bentuk Bersesuaian Umur (Kod Kanak-kanak / AADC)",
      "英國《通用資料保護條例》(UK GDPR) 與《適齡設計規範》(AADC)"
    ),
    minorConsentAge: 13,
    summaryZh: "默认开启最高隐私模式，关闭位置与画像追踪，AI 交互零 PII 留存。",
    summaryCopy: c(
      "默认开启最高隐私模式，关闭位置与画像追踪，AI 交互零 PII 留存。",
      "Enforces High Privacy by Default, disables profiling/geolocation, and guarantees zero PII retention in AI prompts.",
      "デフォルト最高プライバシー設定を適用し、位置追跡・プロファイリングを無効化、AI対話でのPII保持ゼロを保証します。",
      "최고 수준 기본 프라이버시를 적용하여 위치·프로파일링을 차단하고 AI 대화 내 PII 무보관을 보장합니다.",
      "Menguatkuasakan Privasi Tinggi Secara Lalai, mematikan penjejakan profil dan menjamin sifar penyimpanan PII.",
      "預設開啟最高隱私模式，關閉位置與畫像追蹤，AI 互動零 PII 留存。"
    ),
  },
  US: {
    regionCode: "US",
    regulationName: "美国《儿童在线隐私保护法》(COPPA) 与《家庭教育权利和隐私法》(FERPA)",
    regulationNameEn: "US COPPA & FERPA Student Privacy",
    regulationNameCopy: c(
      "美国《儿童在线隐私保护法》(COPPA) 与《家庭教育权利和隐私法》(FERPA)",
      "US COPPA (Children's Online Privacy Protection Act) & FERPA",
      "米国児童オンラインプライバシー保護法（COPPA）および教育記録プライバシー法（FERPA）",
      "미국 아동 온라인 개인정보 보호법(COPPA) 및 가족교육권리·프라이버시법(FERPA)",
      "Akta Perlindungan Privasi Dalam Talian Kanak-kanak AS (COPPA) & FERPA",
      "美國《兒童線上隱私保護法》(COPPA) 與《家庭教育權利與隱私法》(FERPA)"
    ),
    minorConsentAge: 13,
    summaryZh:
      "符合 COPPA 13 岁以下可验证家长同意（VPC）与 FERPA 教育记录脱敏要求，禁止向第三方模型泄露学生 PII。",
    summaryCopy: c(
      "符合 COPPA 13 岁以下可验证家长同意（VPC）与 FERPA 教育记录脱敏要求，禁止向第三方模型泄露学生 PII。",
      "Complies with COPPA Verifiable Parental Consent (<13) and FERPA de-identification; zero student PII sent to third-party LLMs.",
      "COPPA（13歳未満の保護者同意）およびFERPA教育記録非識別化に準拠し、第三者LLMへのPII送信を完全遮断します。",
      "COPPA(13세 미만 부모 동의) 및 FERPA 교육기록 비식별화 규정을 준수하며 외부 모델로의 학생 PII 유출을 금지합니다.",
      "Mematuhi Kebenaran Ibu Bapa COPPA (<13) dan FERPA; tiada PII pelajar dihantar kepada model pihak ketiga.",
      "符合 COPPA 13 歲以下可驗證家長同意（VPC）與 FERPA 教育紀錄去識別化要求，禁止向第三方模型洩露學生 PII。"
    ),
  },
};

export function getLocalizedPrivacyRegime(
  regionCode: RegionCode,
  locale: LocaleCode
): { regulationName: string; minorConsentAge: number; summary: string } {
  const spec = PRIVACY_REGIMES[regionCode] ?? PRIVACY_REGIMES.CN;
  return {
    regulationName: uiPick(locale, spec.regulationNameCopy),
    minorConsentAge: spec.minorConsentAge,
    summary: uiPick(locale, spec.summaryCopy),
  };
}

/**
 * Deterministic non-reversible pseudonymous token so student real IDs never leave local DB
 */
export function computeAnonToken(userId: string, regionCode: RegionCode): string {
  const salted = `omnigraph_salt_v2::${regionCode}::${userId}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < salted.length; i++) {
    const c = salted.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 16777619) >>> 0;
    h2 ^= c + i;
    h2 = Math.imul(h2, 2246822519) >>> 0;
  }
  return `anon_${regionCode.toLowerCase()}_${h1.toString(16).padStart(8, "0").slice(0, 6)}${h2
    .toString(16)
    .padStart(8, "0")
    .slice(0, 4)}`;
}

export interface SanitizeInput {
  rawText: string;
  userId: string;
  displayName?: string;
  regionCode: RegionCode;
  locale?: LocaleCode;
}

export interface SanitizeResult {
  sanitizedText: string;
  redactedTypes: string[];
  regulation: string;
  anonToken: string;
}

/**
 * Reserved STEM chemical element symbols, trigonometric/logarithmic functions, and math operators
 * that must NEVER be stripped when matching single-word Latin name parts (e.g. "Mei Tan" or "Al Li").
 */
const STEM_RESERVED_LOWER = new Set<string>([
  "al", "li", "na", "mg", "ca", "fe", "cu", "zn", "ag", "au", "hg", "pb", "sn", "si",
  "he", "ne", "ar", "kr", "xe", "rn", "cl", "br", "mn", "cr", "co", "ni", "ba", "pt",
  "ti", "be", "sc", "ga", "ge", "as", "se", "rb", "sr", "zr", "mo", "pd", "cd", "in",
  "sb", "te", "cs", "la", "ce", "nd", "sm", "eu", "gd", "tb", "dy", "er", "yb", "hf",
  "ta", "re", "os", "ir", "tl", "bi", "po", "at", "fr", "ra", "ac", "th", "pa",
  "sin", "cos", "tan", "cot", "sec", "csc", "asin", "acos", "atan",
  "sinh", "cosh", "tanh", "log", "ln", "exp", "max", "min", "lim",
  "mod", "gcd", "lcm", "sum", "sup", "inf", "det", "dim", "deg", "rad",
  "mol", "ohm", "cal", "atm", "bar", "xor", "and", "not",
]);

const NON_NAME_INTRO_WORDS = new Set<string>([
  "a", "an", "the", "in", "at", "on", "from", "to", "for", "with", "of", "by", "as",
  "and", "or", "but", "so", "not", "very", "really", "still", "just", "also", "here",
  "there", "now", "ready", "sure", "unsure", "confused", "stuck", "lost", "happy",
  "sad", "fine", "good", "bad", "ok", "okay", "right", "wrong", "correct", "incorrect",
  "done", "finished", "trying", "solving", "working", "learning", "studying", "doing",
  "getting", "having", "looking", "asking", "wondering", "using", "checking", "testing",
  "finding", "calculating", "simplifying", "factoring", "expanding", "reading", "writing",
  "solve", "find", "calculate", "compute", "evaluate", "simplify", "prove", "determine",
  "factor", "expand", "graph", "please", "help", "can", "could", "how", "what", "why",
  "student", "teacher", "parent", "learner", "grade", "year", "form", "class", "primary",
  "secondary", "junior", "senior", "pelajar", "murid", "guru", "darjah", "tingkatan",
  "kelas", "keliru", "faham", "cuba", "sedang", "dari", "di", "dan",
]);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 1:1 UTF-16 code-unit-preserving halfwidth normalization view.
 * Maps fullwidth digits `０-９` (\uFF10-\uFF19), fullwidth Latin `Ａ-Ｚａ-ｚ` (\uFF21-\uFF3A, \uFF41-\uFF5A),
 * and fullwidth symbols `＠` (\uFF20), `．` (\uFF0E), `－` (\uFF0D), `＋` (\uFF0B), `（` (\uFF08), `）` (\uFF09),
 * `：` (\uFF1A), `　` (\u3000) 1-to-1 to ASCII so regex spans align identically with original text indices.
 */
function toHalfwidthAsciiView(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (
      (code >= 0xff10 && code <= 0xff19) ||
      (code >= 0xff21 && code <= 0xff3a) ||
      (code >= 0xff41 && code <= 0xff5a)
    ) {
      out += String.fromCharCode(code - 0xfee0);
    } else if (code === 0xff20) {
      out += "@";
    } else if (code === 0xff0e) {
      out += ".";
    } else if (code === 0xff0d) {
      out += "-";
    } else if (code === 0xff0b) {
      out += "+";
    } else if (code === 0xff08) {
      out += "(";
    } else if (code === 0xff09) {
      out += ")";
    } else if (code === 0xff1a) {
      out += ":";
    } else if (code === 0x3000) {
      out += " ";
    } else {
      out += input[i];
    }
  }
  return out;
}

function replaceWithHalfwidthView(
  source: string,
  pattern: RegExp,
  replacer: (
    viewMatch: string,
    origMatch: string,
    groups: Array<string | undefined>
  ) => string | null
): { text: string; changed: boolean } {
  const flags = pattern.flags.includes("g")
    ? pattern.flags
    : `${pattern.flags}g`;
  const re = new RegExp(pattern.source, flags);
  const view = toHalfwidthAsciiView(source);
  let out = "";
  let lastIdx = 0;
  let changed = false;
  let m: RegExpExecArray | null;
  while ((m = re.exec(view)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    const origSlice = source.slice(start, end);
    const replacement = replacer(m[0], origSlice, m.slice(1));
    if (replacement !== null && replacement !== origSlice) {
      out += source.slice(lastIdx, start) + replacement;
      lastIdx = end;
      changed = true;
    }
    if (m[0].length === 0) {
      re.lastIndex += 1;
    }
  }
  if (!changed) return { text: source, changed: false };
  out += source.slice(lastIdx);
  return { text: out, changed: true };
}

function redactCjkNameBothScripts(
  sourceText: string,
  cjkName: string
): { nextText: string; changed: boolean } {
  const trimmed = cjkName.trim();
  if (trimmed.length < 2) return { nextText: sourceText, changed: false };
  const targetTrad = toTraditionalChinese(trimmed);
  let out = "";
  let changed = false;
  let idx = 0;
  const n = trimmed.length;
  while (idx < sourceText.length) {
    if (idx + n <= sourceText.length) {
      const slice = sourceText.slice(idx, idx + n);
      if (
        slice === trimmed ||
        (/[\u3400-\u9fff]/.test(slice) && toTraditionalChinese(slice) === targetTrad)
      ) {
        out += "[REDACTED_NAME]";
        changed = true;
        idx += n;
        continue;
      }
    }
    out += sourceText[idx];
    idx += 1;
  }
  return { nextText: out, changed };
}

/**
 * Strips student PII (real names, emails, phone numbers, ID cards, school names)
 * while preserving mathematical formulas, chemical equations, fractions, ratios, and trig/scientific notation.
 */
export function sanitizeForExternalAi(input: SanitizeInput): SanitizeResult {
  let text = input.rawText.replace(/[\u200B-\u200D\u2060\uFEFF]/g, "");
  const cleanInputDisplayName = input.displayName?.replace(
    /[\u200B-\u200D\u2060\uFEFF]/g,
    ""
  );
  const redactedSet = new Set<string>();
  const anonToken = computeAnonToken(input.userId, input.regionCode);

  // 1. Strip known user displayName & safe name parts (protecting STEM formulas like 2Al, LiOH, Tan(45°))
  if (cleanInputDisplayName) {
    const rawFull = toHalfwidthAsciiView(cleanInputDisplayName).trim();
    const cleanFull = rawFull
      .replace(/\s*[(\uff08][^)\uff09]*[)\uff09]\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    // 1a. Full name match (CJK Simplified/Traditional or multi-word Latin name like "Mei Tan" / "Al Li")
    for (const fullCandidate of new Set([rawFull, cleanFull])) {
      if (!fullCandidate || fullCandidate.length < 2) continue;
      if (/^[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3·・\s]{2,}$/.test(fullCandidate)) {
        const res = redactCjkNameBothScripts(text, fullCandidate);
        if (res.changed) {
          text = res.nextText;
          redactedSet.add("STUDENT_NAME");
        }
      } else if (/\s/.test(fullCandidate)) {
        const escapedWords = fullCandidate
          .split(/\s+/)
          .filter(Boolean)
          .map(escapeRegExp)
          .join("\\s+");
        if (escapedWords) {
          const fullLatinRe = new RegExp(
            `(?<![A-Za-z0-9_])${escapedWords}(?![A-Za-z0-9_(])`,
            "gi"
          );
          const replaced = replaceWithHalfwidthView(
            text,
            fullLatinRe,
            () => "[REDACTED_NAME]"
          );
          if (replaced.changed) {
            text = replaced.text;
            redactedSet.add("STUDENT_NAME");
          }
        }
      }
    }

    // 1b. Individual name parts (CJK >= 2 chars; Latin strictly >= 3 chars AND not STEM-reserved, with strict word & non-call boundaries)
    const parts = cleanFull
      .split(/[\s()（）·・]+/)
      .map((s) => s.trim())
      .filter(
        (s) =>
          s.length >= 2 &&
          !/^(?:Ms|Mr|Mrs|Dr|Prof|G\d+|P\d+|S\d+|Y\d+|K\d+|Sec\d+|Form\d+)$/i.test(s)
      );

    for (const token of parts) {
      if (/^[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]{2,}$/.test(token)) {
        const res = redactCjkNameBothScripts(text, token);
        if (res.changed) {
          text = res.nextText;
          redactedSet.add("STUDENT_NAME");
        }
      } else if (/^[A-Za-z][A-Za-z'-]*$/.test(token)) {
        if (token.length < 3 || STEM_RESERVED_LOWER.has(token.toLowerCase())) {
          continue;
        }
        const tokenRe = new RegExp(
          `(?<![A-Za-z0-9_])${escapeRegExp(token)}(?![A-Za-z0-9_(])`,
          "gi"
        );
        const replaced = replaceWithHalfwidthView(
          text,
          tokenRe,
          () => "[REDACTED_NAME]"
        );
        if (replaced.changed) {
          text = replaced.text;
          redactedSet.add("STUDENT_NAME");
        }
      }
    }
  }

  // 2. Strip School names across zh-CN, zh-TW, ja, ko, ms, and en FIRST
  // (so school+name self-introductions like "〇〇中学校の佐藤健太です" cleanly redact both school AND name!)
  const schoolCjkRegex =
    /(私は|ぼくは|わたしは|僕は|我在|我是|就读于|就讀於|来自|來自)?([\u3005\u3007\u25cb\u25ef\u3040-\u30ff\u3400-\u9fffA-Za-z0-9]{1,14}(?:实验中学|實驗中學|外国语学校|外國語學校|第一中学|第一中學|第二中学|第二中學|第三中学|第三中學|附属中学|附屬中學|国际学校|國際學校|国民中学|國民中學|国民小学|國民小學|中等教育学校|女子高等学校|高等学校|女子中学|女子中學|女書院|女书院|書院|书院|学園|学园|學園|学院|學院|中學校|中学校|小學校|小学校|高级中学|高級中學|高校|国中|國中|国小|國小|小学|小學|中学|中學))/g;
  if (schoolCjkRegex.test(text)) {
    text = text.replace(
      schoolCjkRegex,
      (_m, lead: string | undefined) => `${lead ?? ""}[REDACTED_SCHOOL]`
    );
    redactedSet.add("SCHOOL_NAME");
  }

  const schoolKoRegex =
    /[\uac00-\ud7a3A-Za-z0-9]{1,14}(?:외국어고등학교|과학고등학교|국제고등학교|예술고등학교|체육고등학교|자율형사립고|영재학교|국제학교|초등학교|중학교|고등학교|외고|과학고|영재고|국제고|자사고|특목고|여고|여중)/g;
  if (schoolKoRegex.test(text)) {
    text = text.replace(schoolKoRegex, "[REDACTED_SCHOOL]");
    redactedSet.add("SCHOOL_NAME");
  }

  const schoolMyPrefixRegex =
    /\b(?:SMJK|SMKA|SMK|SK|SJK\s*\([CT]\)|SJKC|SJKT|MRSM|Sekolah\s+(?:Menengah\s+)?(?:Kebangsaan|Jenis\s+Kebangsaan(?:\s*\([CT]\))?|Agama|Berasrama\s+Penuh|Sains))\s+[A-Z0-9][a-zA-Z0-9'.-]*(?:\s+[A-Z0-9][a-zA-Z0-9'.-]*){0,3}/g;
  if (schoolMyPrefixRegex.test(text)) {
    text = text.replace(schoolMyPrefixRegex, "[REDACTED_SCHOOL]");
    redactedSet.add("SCHOOL_NAME");
  }

  const schoolEnSuffixRegex =
    /\b(?:St\.?\s+)?[A-Z][a-zA-Z0-9'.-]*(?:\s+(?:of|the|and|for|de|la|[A-Z][a-zA-Z0-9'.-]*)){0,4}\s+(?:High School|Secondary School|Primary School|Elementary School|Middle School|Grammar School|Public School|Preparatory School|Prep School|International School|Independent School|Girls'\s+School|Boys'\s+School|Girls\s+School|Boys\s+School|Co-educational\s+College|Junior College|Sixth Form College|Institution|College|Academy)\b/g;
  if (schoolEnSuffixRegex.test(text)) {
    text = text.replace(schoolEnSuffixRegex, "[REDACTED_SCHOOL]");
    redactedSet.add("SCHOOL_NAME");
  }

  // 3. Strip 6-locale self-introduced names (zh-CN, zh-TW, en, ja, ko, ms)
  const selfIntroZh =
    /(我叫|我是(?:\[REDACTED_SCHOOL\](?:的)?)?|学生姓名[:：]\s*|學生姓名[:：]\s*|姓名[:：]\s*)(?!(?:学生|學生|老师|老師|家长|家長|初[一二三]|高[一二三]|小[一二三四五六]))([\u3400-\u9fff]{2,4})/g;
  if (selfIntroZh.test(text)) {
    text = text.replace(selfIntroZh, "$1[REDACTED_NAME]");
    redactedSet.add("SELF_INTRO_NAME");
  }

  // Explicit name cue ("my name is ...", "student name: ...", "nama saya ...") — case-insensitive & multiline-safe
  const selfIntroExplicitLatin =
    /\b(my[ \t]+name[ \t]+is[ \t]*(?:\r?\n[ \t]*)?|[ \t]*student[ \t]+name[ \t]*[:][ \t]*(?:\r?\n[ \t]*)?|nama[ \t]+saya(?:[ \t]+ialah)?[ \t]*(?:\r?\n[ \t]*)?|nama(?:[ \t]+murid|[ \t]+pelajar)?[ \t]*[:][ \t]*(?:\r?\n[ \t]*)?)([A-Za-z][a-zA-Z'-]{1,20}(?:[ \t]+(?:bin|binti|bt|a\/l|a\/p|[A-Za-z][a-zA-Z'-]{1,20})){0,3})(?![A-Za-z0-9_(])/gi;
  {
    const explicitIntroRes = replaceWithHalfwidthView(
      text,
      selfIntroExplicitLatin,
      (_viewMatch, origMatch, groups) => {
        const prefix = groups[0] ?? "";
        const rawName = groups[1] ?? "";
        const origPrefix = origMatch.slice(0, prefix.length);
        const origName = origMatch.slice(prefix.length);
        const tokenMatches = Array.from(origName.matchAll(/\S+/g));
        let validCount = 0;
        let consumedEnd = 0;
        for (const tm of tokenMatches) {
          const tok = toHalfwidthAsciiView(tm[0]);
          const low = tok.toLowerCase();
          if (/^(?:bin|binti|bt|a\/l|a\/p)$/i.test(tok)) {
            if (validCount > 0) {
              validCount += 1;
              consumedEnd = (tm.index ?? 0) + tm[0].length;
            }
            continue;
          }
          if (NON_NAME_INTRO_WORDS.has(low)) {
            break;
          }
          validCount += 1;
          consumedEnd = (tm.index ?? 0) + tm[0].length;
        }
        if (validCount === 0) return null;
        redactedSet.add("SELF_INTRO_NAME");
        const remainder = origName.slice(consumedEnd);
        return `${origPrefix}[REDACTED_NAME]${remainder}`;
      }
    );
    text = explicitIntroRes.text;
  }

  // Conversational "I am <Name>" / "I'm <Name>" / "Saya ialah <Name>" — case-insensitive, filtered against non-name words
  const selfIntroIAmRegex =
    /\b(i[ \t]+am[ \t]+|i'm[ \t]+|saya[ \t]+ialah[ \t]+)([A-Za-z][a-zA-Z'-]{1,20}(?:[ \t]+(?:bin|binti|bt|a\/l|a\/p|[A-Za-z][a-zA-Z'-]{1,20})){0,2})(?![A-Za-z0-9_(])/gi;
  {
    const iAmRes = replaceWithHalfwidthView(
      text,
      selfIntroIAmRegex,
      (_viewMatch, origMatch, groups) => {
        const prefix = groups[0] ?? "";
        const origPrefix = origMatch.slice(0, prefix.length);
        const origCandidate = origMatch.slice(prefix.length);
        const tokenMatches = Array.from(origCandidate.matchAll(/\S+/g));
        let validCount = 0;
        let consumedEnd = 0;
        for (const tm of tokenMatches) {
          const tok = toHalfwidthAsciiView(tm[0]);
          const low = tok.toLowerCase();
          if (/^(?:bin|binti|bt|a\/l|a\/p)$/i.test(tok)) {
            if (validCount > 0) {
              validCount += 1;
              consumedEnd = (tm.index ?? 0) + tm[0].length;
            }
            continue;
          }
          if (
            NON_NAME_INTRO_WORDS.has(low) ||
            (validCount === 0 && STEM_RESERVED_LOWER.has(low)) ||
            /^(?:solving|finding|computing|evaluating|simplifying|graphing|\w+ing|\w+ed)$/i.test(
              tok
            )
          ) {
            break;
          }
          validCount += 1;
          consumedEnd = (tm.index ?? 0) + tm[0].length;
        }
        if (validCount === 0) return null;
        redactedSet.add("SELF_INTRO_NAME");
        const remainder = origCandidate.slice(consumedEnd);
        return `${origPrefix}[REDACTED_NAME]${remainder}`;
      }
    );
    text = iAmRes.text;
  }

  // Japanese self-intro: both "私は佐藤健太です" AND school/grade-qualified "〇〇中学校の佐藤健太です" / "〜と申します"
  const selfIntroJaSchool =
    /((?:\[REDACTED_SCHOOL\]|(?:中学|高校|小学)?\s*\d+\s*年(?:\s*[A-Za-z0-9\d]+\s*組)?)\s*の\s*)([\u3005\u3040-\u30ff\u3400-\u9fff]{2,8})(?=\s*(?:です|と申します|といいます|だよ)|[、。！!\n]|$)/g;
  if (selfIntroJaSchool.test(text)) {
    text = text.replace(selfIntroJaSchool, "$1[REDACTED_NAME]");
    redactedSet.add("SELF_INTRO_NAME");
  }
  const selfIntroJaDirect =
    /(私は|ぼくは|わたしは|僕は|氏名[:：]\s*|名前[:：]\s*|生徒名[:：]\s*)(?!(?:中学生|高校生|小学生|生徒))([\u3005\u3040-\u30ff\u3400-\u9fff]{2,8})(?=\s*(?:です|と申します|といいます|だよ)|[、。！!\n]|$)/g;
  if (selfIntroJaDirect.test(text)) {
    text = text.replace(selfIntroJaDirect, "$1[REDACTED_NAME]");
    redactedSet.add("SELF_INTRO_NAME");
  }
  const selfIntroJaPolite =
    /(?<![のはがをにでと])([\u3005\u3400-\u9fff]{2,6})(?=\s*と申します)/g;
  if (selfIntroJaPolite.test(text)) {
    text = text.replace(selfIntroJaPolite, "[REDACTED_NAME]");
    redactedSet.add("SELF_INTRO_NAME");
  }

  // Korean self-intro
  const selfIntroKo =
    /(제\s*이름은\s*|저는\s*(?:\[REDACTED_SCHOOL\]\s*(?:에\s*다니는\s*|\d+\s*학년\s*)?)?|성명[:：]\s*|이름[:：]\s*)(?!학생)([\uac00-\ud7a3]{2,4})(?=\s*(?:입니다|이에요|예요|이고|이며|학생입니다)|[,.!\s]|$)/g;
  if (selfIntroKo.test(text)) {
    text = text.replace(selfIntroKo, "$1[REDACTED_NAME]");
    redactedSet.add("SELF_INTRO_NAME");
  }

  // 4. Strip Email addresses (including fullwidth `＠` / `．` / fullwidth Latin)
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  {
    const res = replaceWithHalfwidthView(text, emailRegex, () => "[REDACTED_EMAIL]");
    if (res.changed) {
      text = res.text;
      redactedSet.add("EMAIL");
    }
  }

  // 5. Strip National IDs BEFORE phone checks (halfwidth-normalized view catches fullwidth IDs too):
  //    - HKID (parenthesized & unparenthesized, 1-2 letters + 6 digits + check [0-9Aa], case-insensitive, without trailing \b bug!)
  const hkidRegex =
    /(?<![A-Za-z0-9])[A-Za-z]{1,2}\d{6}(?:\([0-9Aa]\)|[0-9Aa])(?![A-Za-z0-9(])/g;
  {
    const res = replaceWithHalfwidthView(text, hkidRegex, () => "[REDACTED_ID]");
    if (res.changed) {
      text = res.text;
      redactedSet.add("GOVT_ID");
    }
  }

  //    - UK National Insurance Number (NINO, including HMRC QQ prefix)
  const ukNinoRegex =
    /\b[A-CEGHJ-TW-Z]{2}\s?\d{2}\s?\d{2}\s?\d{2}\s?[A-D]\b/gi;
  {
    const res = replaceWithHalfwidthView(text, ukNinoRegex, () => "[REDACTED_ID]");
    if (res.changed) {
      text = res.text;
      redactedSet.add("GOVT_ID");
    }
  }

  //    - CN 18-digit ID, TW ID, SG NRIC/FIN, MY MyKad, KR RRN, US SSN
  const nationalIdRegex =
    /(?<!\d|\d\.)\b(?:\d{17}[\dXx]|\d{6}[\s-](?:19|20)\d{6}[\s-]\d{3}[\dXx]|[A-Z][1289]\d{8}|[STFGM]\d{7}[A-Z]|\d{6}-\d{2}-\d{4}|\d{6}-[1-8]\d{6}|\d{3}-\d{2}-\d{4})\b(?!\d|\.\d)/gi;
  {
    const res = replaceWithHalfwidthView(text, nationalIdRegex, () => "[REDACTED_ID]");
    if (res.changed) {
      text = res.text;
      redactedSet.add("GOVT_ID");
    }
  }

  // 6. Strip Mobile / Phone numbers across CN, HK, TW, SG, MY, JP, KR, UK, US (including fullwidth digits `０-９` & `＋`/`－`)
  //    Carefully guarded against decimal constants like 3.14159265358 while allowing sentence-final periods!
  const usParenPhoneRegex = /\(\d{3}\)\s*\d{3}[\s-]?\d{4}\b(?!\d|\.\d)/g;
  {
    const res = replaceWithHalfwidthView(text, usParenPhoneRegex, () => "[REDACTED_PHONE]");
    if (res.changed) {
      text = res.text;
      redactedSet.add("PHONE");
    }
  }

  const intlPhoneRegex =
    /(?<![A-Za-z0-9]|\d\.)\+\d{1,3}[\s.-]?\(?\d{1,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b(?!\d|\.\d)/g;
  {
    const res = replaceWithHalfwidthView(text, intlPhoneRegex, () => "[REDACTED_PHONE]");
    if (res.changed) {
      text = res.text;
      redactedSet.add("PHONE");
    }
  }

  const regionalPhoneRegex =
    /(?<!\d|\d\.)(?:\b1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}\b|\b07\d{3}[\s-]?(?:\d{6}|\d{3}[\s-]?\d{3})\b|\b09\d{2}[\s-]?\d{3}[\s-]?\d{3}\b|\b01\d[\s-]?\d{3,4}[\s-]?\d{4}\b|\b0[789]0[\s-]?\d{4}[\s-]?\d{4}\b|\b0\d{1,4}-\d{1,4}-\d{4}\b|\b\d{3}[-.]\d{3,4}[-.]\d{4}\b|\b[5689]\d{3}(?:[ ]|-)\d{4}\b)(?!\d|\.\d)/g;
  {
    const res = replaceWithHalfwidthView(text, regionalPhoneRegex, () => "[REDACTED_PHONE]");
    if (res.changed) {
      text = res.text;
      redactedSet.add("PHONE");
    }
  }

  // HK / SG 8-digit phone numbers with label OR conversational contact cues ("Reach me at 91234567", "contact me at 81234567")
  const hkSgContextPhoneRegex =
    /((?:(?:reach|contact|call|text|whatsapp|sms|msg|message|hubungi)\s+(?:me\s+)?(?:at|on|via)?\s*[:]*\s*)|(?:(?:tel|phone|mobile|hp|whatsapp|sms|msg|call|contact|reach|电话|電話|手机|手機|号码|號碼|联络|聯絡)\s*[:]*\s*))(?<!\d|\d\.)([235689]\d{3}[\s-]?\d{4})\b(?!\d|\.\d)/gi;
  {
    const res = replaceWithHalfwidthView(
      text,
      hkSgContextPhoneRegex,
      (_viewMatch, origMatch, groups) => {
        const prefixLen = (groups[0] ?? "").length;
        return `${origMatch.slice(0, prefixLen)}[REDACTED_PHONE]`;
      }
    );
    if (res.changed) {
      text = res.text;
      redactedSet.add("PHONE");
    }
  }

  return {
    sanitizedText: text,
    redactedTypes: Array.from(redactedSet),
    regulation: getLocalizedPrivacyRegime(
      input.regionCode,
      input.locale ?? "zh-CN"
    ).regulationName,
    anonToken,
  };
}
