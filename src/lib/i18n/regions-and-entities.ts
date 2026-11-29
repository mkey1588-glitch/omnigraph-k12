import type { LocaleCode, RegionCode, RegionMetadata } from "@/types/taxonomy";

export interface LocaleOption {
  code: LocaleCode;
  label: string;
  shortLabel: string;
  htmlLang: string;
}

export const LOCALE_OPTIONS: LocaleOption[] = [
  { code: "zh-CN", label: "简体中文", shortLabel: "简", htmlLang: "zh-CN" },
  { code: "zh-TW", label: "繁體中文", shortLabel: "繁", htmlLang: "zh-Hant" },
  { code: "en", label: "English", shortLabel: "EN", htmlLang: "en" },
  { code: "ja", label: "日本語", shortLabel: "日", htmlLang: "ja" },
  { code: "ko", label: "한국어", shortLabel: "한", htmlLang: "ko" },
  { code: "ms", label: "Bahasa Melayu", shortLabel: "BM", htmlLang: "ms" },
];

export const REGION_NAME_BY_LOCALE: Record<RegionCode, Record<LocaleCode, string>> = {
  CN: {
    "zh-CN": "中国大陆",
    "zh-TW": "中國大陸",
    en: "Mainland China",
    ja: "中国本土",
    ko: "중국 본토",
    ms: "Tanah Besar China",
  },
  HK: {
    "zh-CN": "中国香港",
    "zh-TW": "中國香港",
    en: "Hong Kong SAR",
    ja: "香港",
    ko: "홍콩",
    ms: "Hong Kong",
  },
  TW: {
    "zh-CN": "中国台湾",
    "zh-TW": "台灣",
    en: "Taiwan",
    ja: "台湾",
    ko: "대만",
    ms: "Taiwan",
  },
  SG: {
    "zh-CN": "新加坡",
    "zh-TW": "新加坡",
    en: "Singapore",
    ja: "シンガポール",
    ko: "싱가포르",
    ms: "Singapura",
  },
  MY: {
    "zh-CN": "马来西亚",
    "zh-TW": "馬來西亞",
    en: "Malaysia",
    ja: "マレーシア",
    ko: "말레이시아",
    ms: "Malaysia",
  },
  JP: {
    "zh-CN": "日本",
    "zh-TW": "日本",
    en: "Japan",
    ja: "日本",
    ko: "일본",
    ms: "Jepun",
  },
  KR: {
    "zh-CN": "韩国",
    "zh-TW": "韓國",
    en: "South Korea",
    ja: "韓国",
    ko: "대한민국",
    ms: "Korea Selatan",
  },
  UK: {
    "zh-CN": "英国",
    "zh-TW": "英國",
    en: "United Kingdom",
    ja: "イギリス",
    ko: "영국",
    ms: "United Kingdom",
  },
  US: {
    "zh-CN": "美国",
    "zh-TW": "美國",
    en: "United States",
    ja: "アメリカ",
    ko: "미국",
    ms: "Amerika Syarikat",
  },
};

export interface LocalizedRegionProfile {
  name: string;
  labelWithSystem: string;
  schoolSystem: string;
  curriculumName: string;
  flagshipExams: string[];
  privacyRegulation: string;
}

const REGION_EN_PROFILE: Record<RegionCode, Omit<LocalizedRegionProfile, "name">> = {
  CN: {
    labelWithSystem: "Mainland China (6-3 / 5-4 System)",
    schoolSystem: "Primary 6 + Lower Secondary 3 + Upper Secondary 3",
    curriculumName: "MOE 2022 Compulsory Standards (2025 Rev.) & Senior High Curriculum",
    flagshipExams: ["Zhongkao (G9)", "New Gaokao (3+1+2 / 3+3)"],
    privacyRegulation: "China PIPL (Minor Personal Data Provisions)",
  },
  HK: {
    labelWithSystem: "Hong Kong (HKDSE Bilingual)",
    schoolSystem: "Primary P1–P6 + Secondary S1–S6",
    curriculumName: "HK EDB Curriculum Guide (EMI / CMI Dual Track)",
    flagshipExams: ["Pre-S1 / Internal Assessments", "HKDSE (Compulsory + M1/M2)"],
    privacyRegulation: "Hong Kong PDPO (Personal Data Privacy Ordinance)",
  },
  TW: {
    labelWithSystem: "Taiwan (12-Year 108 Curriculum)",
    schoolSystem: "Elementary 6 + Junior High 3 + Senior High 3 (Math A / B)",
    curriculumName: "12-Year Basic Education Curriculum Guidelines (108 Syllabus)",
    flagshipExams: ["CAP (Junior High Exam)", "GSAT", "AST Subject Exam"],
    privacyRegulation: "Taiwan PDPA (Personal Data Protection Act)",
  },
  SG: {
    labelWithSystem: "Singapore (MOE Syllabus)",
    schoolSystem: "Primary P1–P6 + Secondary Sec 1–4 (Full SBB G1/G2/G3) + JC 1–2",
    curriculumName: "Singapore MOE Curriculum (CPA Bar Modeling + E-Math / A-Math)",
    flagshipExams: ["PSLE", "GCE O-Level / N-Level", "Singapore-Cambridge GCE A-Level"],
    privacyRegulation: "Singapore PDPA (Children's Data Guidelines)",
  },
  MY: {
    labelWithSystem: "Malaysia (KSSR / KSSM / DLP & UEC)",
    schoolSystem: "Primary Tahun 1–6 + Secondary Tingkatan 1–5 (DLP) + Form 6 / UEC",
    curriculumName: "KPM DSKP KSSR & KSSM (Dual Language Programme) + UEC",
    flagshipExams: ["UASA", "SPM (Sijil Pelajaran Malaysia)", "STPM / UEC"],
    privacyRegulation: "Malaysia PDPA 2010 (2024 Amendment)",
  },
  JP: {
    labelWithSystem: "Japan (MEXT Course of Study)",
    schoolSystem: "Elementary 6 + Lower Secondary 3 + Upper Secondary 3",
    curriculumName: "MEXT Course of Study (Math I/II/III/A/B/C & Science)",
    flagshipExams: ["Junior High Entrance", "High School Entrance", "Common Test for University Admissions"],
    privacyRegulation: "Japan APPI (Act on the Protection of Personal Information)",
  },
  KR: {
    labelWithSystem: "South Korea (2022 Revised Curriculum)",
    schoolSystem: "Elementary 6 + Middle School 3 + High School 3 (Credit System)",
    curriculumName: "MOE 2022 Revised National Curriculum (Common Math / Algebra / Calculus)",
    flagshipExams: ["School GPA (Naesin)", "CSAT (Suneung)"],
    privacyRegulation: "Korea PIPA (Under-14 Guardian Consent Rules)",
  },
  UK: {
    labelWithSystem: "United Kingdom (KS1–KS5 / GCSE)",
    schoolSystem: "Primary (KS1–KS2, Y1–Y6) + Secondary (KS3–KS4, Y7–Y11) + Sixth Form (Y12–Y13)",
    curriculumName: "National Curriculum in England & Cambridge IGCSE / A-Level",
    flagshipExams: ["KS2 SATs", "11+ Entrance", "GCSE / IGCSE", "A-Level"],
    privacyRegulation: "UK GDPR & Age Appropriate Design Code (Children's Code)",
  },
  US: {
    labelWithSystem: "United States (CCSS / NGSS / AP)",
    schoolSystem: "Elementary (K–5) + Middle School (6–8) + High School (9–12)",
    curriculumName: "Common Core State Standards (CCSS) + NGSS + College Board AP",
    flagshipExams: ["NWEA MAP Growth", "SAT / ACT", "AP Exams"],
    privacyRegulation: "US COPPA & FERPA (Verifiable Parental Consent <13)",
  },
};

const REGION_JA_PROFILE: Record<RegionCode, Omit<LocalizedRegionProfile, "name">> = {
  CN: {
    labelWithSystem: "中国本土（6・3制 / 5・4制の学校制度）",
    schoolSystem: "小学校 6年＋初級中学 3年＋高級中学 3年の構成",
    curriculumName: "中国教育部 2022 義務教育カリキュラム基準（2025年改訂）＆普通高校課程",
    flagshipExams: ["中考（高校進学テスト）", "新高考（共通大学入試テスト 3+1+2 / 3+3）"],
    privacyRegulation: "中国個人情報保護法（PIPL・未成年データ保護規定）",
  },
  HK: {
    labelWithSystem: "香港（HKDSE 中英バイリンガル）",
    schoolSystem: "プライマリ P1–P6 ＋ セカンダリ S1–S6（前期3年＋後期3年）",
    curriculumName: "香港教育局（EDB）カリキュラムガイド（EMI / CMI 2トラック）",
    flagshipExams: ["小6呈分試・校内アセスメント", "HKDSE（香港ディプロマ試験・必修＋M1/M2）"],
    privacyRegulation: "香港個人データ（プライバシー）条例（PDPO）",
  },
  TW: {
    labelWithSystem: "台湾（12年国民基本教育・108カリキュラム要綱）",
    schoolSystem: "国民小学 6年＋国民中学 3年＋高級中等学校 3年（数学A / Bコース）",
    curriculumName: "台湾 12年国民基本教育カリキュラム要綱（108新要綱）",
    flagshipExams: ["国中教育会考（中学修了テスト）", "大学学科能力テスト（GSAT）", "分科テスト（AST）"],
    privacyRegulation: "台湾個人データ保護法（PDPA）",
  },
  SG: {
    labelWithSystem: "シンガポール（MOE 国家カリキュラム）",
    schoolSystem: "小学校 P1–P6 + 中等学校 Sec 1–4（SBB G1/G2/G3）+ 初級カレッジ JC 1–2",
    curriculumName: "シンガポール教育省カリキュラム（CPA バーモデル＋E-Math / A-Math）",
    flagshipExams: ["PSLE（小6修了テスト）", "GCE O-Level / N-Level", "シンガポール・ケンブリッジ GCE A-Level"],
    privacyRegulation: "シンガポール個人データ保護法（PDPA・児童データ指針）",
  },
  MY: {
    labelWithSystem: "マレーシア（KSSR / KSSM / DLP ＆ 独中統考）",
    schoolSystem: "小学校 Tahun 1–6 ＋ 中等学校 Tingkatan 1–5（DLPコース）＋ Form 6 / 独中",
    curriculumName: "マレーシア教育省 KSSR & KSSM（DLP 二言語プログラム）＋ UEC 統考",
    flagshipExams: ["UASA（学年末アセスメント）", "SPM（マレーシア教育修了証）", "STPM / UEC（独中統一テスト）"],
    privacyRegulation: "マレーシア個人データ保護法（PDPA 2010・2024年改正）",
  },
  JP: {
    labelWithSystem: "日本（文部科学省 学習指導要領）",
    schoolSystem: "小学校 1–6年 + 中学校 1–3年 + 高等学校 1–3年",
    curriculumName: "文部科学省 学習指導要領（算数・数学 I/II/III/A/B/C・理科）",
    flagshipExams: ["中学入試", "高校入試", "大学入学共通テスト"],
    privacyRegulation: "個人情報保護法（APPI・未成年者保護規定）",
  },
  KR: {
    labelWithSystem: "韓国（2022年改訂カリキュラム）",
    schoolSystem: "初等学校 1–6年＋中学校 1–3年＋高等学校 1–3年（単位制システム）",
    curriculumName: "韓国教育部 2022年改訂カリキュラム（共通数学・代数・微積分）",
    flagshipExams: ["学校内申アセスメント", "大学修学能力試験（CSAT・スヌン）"],
    privacyRegulation: "韓国個人情報保護法（PIPA・14歳未満の保護者同意ルール）",
  },
  UK: {
    labelWithSystem: "イギリス（KS1–KS5 / GCSE / A-Level）",
    schoolSystem: "初等教育（KS1–KS2, Y1–Y6）+ 中等教育（KS3–KS4, Y7–Y11）+ シックスフォーム（Y12–Y13）",
    curriculumName: "イングランド・ナショナルカリキュラム ＆ ケンブリッジ IGCSE / A-Level",
    flagshipExams: ["KS2 SATs", "11+ セレクション入試", "GCSE / IGCSE", "A-Level"],
    privacyRegulation: "英国 GDPR ＆ 年齢適正デザインコード（Children's Code）",
  },
  US: {
    labelWithSystem: "アメリカ（CCSS / NGSS / AP）",
    schoolSystem: "エレメンタリー（K–5）+ ミドルスクール（6–8）+ ハイスクール（9–12）",
    curriculumName: "米国コモンコア州基準（CCSS）+ 次世代科学基準（NGSS）+ AP",
    flagshipExams: ["NWEA MAP 成長テスト", "SAT / ACT", "AP アドバンスト試験"],
    privacyRegulation: "米国児童オンラインプライバシー保護法（COPPA）＆ FERPA",
  },
};

const REGION_KO_PROFILE: Record<RegionCode, Omit<LocalizedRegionProfile, "name">> = {
  CN: {
    labelWithSystem: "중국 본토 (6·3제 / 5·4제)",
    schoolSystem: "초등학교 6년 + 초급중학 3년 + 고급중학 3년",
    curriculumName: "중국 교육부 2022 의무교육 교육과정 기준(2025 개정) 및 보통고중 교육과정",
    flagshipExams: ["중카오 (고입 시험)", "신가오카오 (3+1+2 / 3+3 대입)"],
    privacyRegulation: "중국 개인정보보호법 (PIPL · 미성년자 보호 규정)",
  },
  HK: {
    labelWithSystem: "홍콩 (HKDSE 중·영 이중언어)",
    schoolSystem: "초등 P1–P6 + 중등 S1–S6 (중등 전기 3년 + 후기 3년)",
    curriculumName: "홍콩 교육국(EDB) 교육과정 가이드 (EMI / CMI 이원 트랙)",
    flagshipExams: ["초6 배정평가 (Pre-S1)", "HKDSE (홍콩 중등교육 학위시험 · 필수 + M1/M2)"],
    privacyRegulation: "홍콩 개인자료(사생활) 보호 조례 (PDPO)",
  },
  TW: {
    labelWithSystem: "대만 (12년 국민기본교육 108 교육과정)",
    schoolSystem: "국민초등 6년 + 국민중학 3년 + 고급중등 3년 (수학 A / B)",
    curriculumName: "대만 12년 국민기본교육 교육과정 강요 (108 교육과정)",
    flagshipExams: ["중학 교육회고 (CAP)", "대학 학과능력측험 (GSAT)", "분과측험 (AST)"],
    privacyRegulation: "대만 개인정보보호법 (PDPA)",
  },
  SG: {
    labelWithSystem: "싱가포르 (MOE 국가 교육과정)",
    schoolSystem: "초등 P1–P6 + 중등 Sec 1–4 (SBB 수준별 G1/G2/G3) + 주니어칼리지 JC 1–2",
    curriculumName: "싱가포르 교육부(MOE) 교육과정 (CPA 막대모델 + E-Math / A-Math)",
    flagshipExams: ["PSLE (초등 졸업시험)", "GCE O-Level / N-Level", "싱가포르-케임브리지 GCE A-Level"],
    privacyRegulation: "싱가포르 개인정보보호법 (PDPA · 아동 데이터 가이드라인)",
  },
  MY: {
    labelWithSystem: "말레이시아 (KSSR / KSSM / DLP 및 독중 통고)",
    schoolSystem: "초등 Tahun 1–6 + 중등 Tingkatan 1–5 (DLP) + Form 6 / 독립중학",
    curriculumName: "말레이시아 교육부 DSKP KSSR & KSSM (DLP 이중언어) + UEC",
    flagshipExams: ["UASA (학업성취도 평가)", "SPM (말레이시아 교육자격시험)", "STPM / UEC"],
    privacyRegulation: "말레이시아 개인정보보호법 (PDPA 2010 · 2024 개정)",
  },
  JP: {
    labelWithSystem: "일본 (문부과학성 학습지도요령)",
    schoolSystem: "초등학교 1–6학년 + 중학교 1–3학년 + 고등학교 1–3학년",
    curriculumName: "일본 문부과학성 학습지도요령 (산수·수학 I/II/III/A/B/C 및 이과)",
    flagshipExams: ["중학교 입시", "고등학교 입시", "대학입학 공통테스트"],
    privacyRegulation: "일본 개인정보보호법 (APPI · 미성년자 보호 규정)",
  },
  KR: {
    labelWithSystem: "대한민국 (2022 개정 교육과정)",
    schoolSystem: "초등학교 1–6학년 + 중학교 1–3학년 + 고등학교 1–3학년 (고교학점제)",
    curriculumName: "교육부 2022 개정 교육과정 성취기준 (공통수학 / 대수 / 미적분)",
    flagshipExams: ["학교 내신", "대학수학능력시험 (CSAT 수능)"],
    privacyRegulation: "개인정보 보호법 (PIPA · 만 14세 미만 법정대리인 동의)",
  },
  UK: {
    labelWithSystem: "영국 (KS1–KS5 / GCSE / A-Level)",
    schoolSystem: "초등(KS1–KS2, Y1–Y6) + 중등(KS3–KS4, Y7–Y11) + 식스폼(Y12–Y13)",
    curriculumName: "잉글랜드 국가 교육과정 및 케임브리지 IGCSE / A-Level",
    flagshipExams: ["KS2 SATs", "11+ 입학시험", "GCSE / IGCSE", "A-Level"],
    privacyRegulation: "영국 GDPR 및 연령 적합 설계 규약 (Children's Code)",
  },
  US: {
    labelWithSystem: "미국 (CCSS / NGSS / AP)",
    schoolSystem: "초등학교(K–5) + 중학교(6–8) + 고등학교(9–12)",
    curriculumName: "미국 공통핵심기준(CCSS) + 차세대 과학기준(NGSS) + 칼리지보드 AP",
    flagshipExams: ["NWEA MAP 성장평가", "SAT / ACT", "AP 시험"],
    privacyRegulation: "미국 아동 온라인 개인정보보호법(COPPA) 및 학생 개인정보법(FERPA)",
  },
};

const REGION_MS_PROFILE: Record<RegionCode, Omit<LocalizedRegionProfile, "name">> = {
  CN: {
    labelWithSystem: "Tanah Besar China (Sistem 6-3 / 5-4)",
    schoolSystem: "Sekolah Rendah 6 Tahun + Menengah Rendah 3 Tahun + Menengah Atas 3 Tahun",
    curriculumName: "Standard Kurikulum Wajib Kementerian Pendidikan China 2022 (Semakan 2025) & Menengah Atas",
    flagshipExams: ["Zhongkao (Gred 9)", "Gaokao Baharu (3+1+2 / 3+3)"],
    privacyRegulation: "Undang-undang Perlindungan Maklumat Peribadi China (PIPL · Peruntukan Bawah Umur)",
  },
  HK: {
    labelWithSystem: "Hong Kong (Dwibahasa HKDSE)",
    schoolSystem: "Rendah P1–P6 + Menengah S1–S6 (Menengah Rendah 3 + Menengah Atas 3)",
    curriculumName: "Panduan Kurikulum Biro Pendidikan HK (EDB · Aliran Dwibahasa EMI / CMI)",
    flagshipExams: ["Penilaian Dalaman Pre-S1", "HKDSE (Teras + M1/M2)"],
    privacyRegulation: "Ordinan Data Peribadi (Privasi) Hong Kong (PDPO)",
  },
  TW: {
    labelWithSystem: "Taiwan (Kurikulum 108 Pendidikan 12 Tahun)",
    schoolSystem: "Sekolah Rendah 6 Tahun + Menengah Rendah 3 Tahun + Menengah Atas 3 Tahun (Mat A / B)",
    curriculumName: "Garis Panduan Kurikulum Pendidikan Asas 12 Tahun Taiwan (Sukatan 108)",
    flagshipExams: ["Peperiksaan Menengah Rendah (CAP)", "Ujian Keupayaan Akademik (GSAT)", "Ujian Subjek AST"],
    privacyRegulation: "Akta Perlindungan Data Peribadi Taiwan (PDPA)",
  },
  SG: {
    labelWithSystem: "Singapura (Sukatan Pelajaran MOE)",
    schoolSystem: "Rendah P1–P6 + Menengah Sec 1–4 (Full SBB G1/G2/G3) + Maktab Rendah JC 1–2",
    curriculumName: "Kurikulum MOE Singapura (Model Bar CPA + E-Math / A-Math)",
    flagshipExams: ["PSLE", "GCE O-Level / N-Level", "GCE A-Level Singapura-Cambridge"],
    privacyRegulation: "Akta Perlindungan Data Peribadi Singapura (PDPA · Garis Panduan Data Kanak-kanak)",
  },
  MY: {
    labelWithSystem: "Malaysia (KSSR / KSSM / DLP & UEC)",
    schoolSystem: "Sekolah Rendah Tahun 1–6 + Sekolah Menengah Tingkatan 1–5 (DLP) + Tingkatan 6 / UEC",
    curriculumName: "KPM DSKP KSSR & KSSM (Program Dwibahasa DLP) & UEC",
    flagshipExams: ["UASA", "SPM (Sijil Pelajaran Malaysia)", "STPM / UEC"],
    privacyRegulation: "Akta Perlindungan Data Peribadi Malaysia (PDPA 2024)",
  },
  JP: {
    labelWithSystem: "Jepun (Garis Panduan Kurikulum MEXT)",
    schoolSystem: "Sekolah Rendah 6 Tahun + Menengah Rendah 3 Tahun + Menengah Atas 3 Tahun",
    curriculumName: "Garis Panduan Pengajaran MEXT Jepun (Matematik I/II/III/A/B/C & Sains)",
    flagshipExams: ["Kemasukan Menengah Rendah", "Kemasukan Sekolah Menengah Atas Jepun", "Ujian Bersama Kemasukan Universiti"],
    privacyRegulation: "Akta Perlindungan Maklumat Peribadi Jepun (APPI · Peraturan Bawah Umur)",
  },
  KR: {
    labelWithSystem: "Korea Selatan (Kurikulum Semakan 2022)",
    schoolSystem: "Sekolah Rendah 6 Tahun + Sekolah Menengah 3 Tahun + Menengah Atas 3 Tahun (Sistem Kredit)",
    curriculumName: "Kurikulum Kebangsaan Semakan 2022 Kementerian Pendidikan Korea (Matematik Umum / Algebra / Kalkulus)",
    flagshipExams: ["Penilaian Sekolah (Naesin)", "CSAT (Suneung)"],
    privacyRegulation: "Akta Perlindungan Maklumat Peribadi Korea (PIPA · Kebenaran Penjaga Bawah 14 Tahun)",
  },
  UK: {
    labelWithSystem: "United Kingdom (KS1–KS5 / GCSE / A-Level)",
    schoolSystem: "Rendah (KS1–KS2, Y1–Y6) + Menengah (KS3–KS4, Y7–Y11) + Tingkatan Enam (Y12–Y13)",
    curriculumName: "Kurikulum Kebangsaan England & Cambridge IGCSE / A-Level",
    flagshipExams: ["KS2 SATs", "Kemasukan 11+", "GCSE / IGCSE", "A-Level"],
    privacyRegulation: "GDPR UK & Kod Reka Bentuk Sesuai Umur (Children's Code)",
  },
  US: {
    labelWithSystem: "Amerika Syarikat (CCSS / NGSS / AP)",
    schoolSystem: "Sekolah Rendah (K–5) + Sekolah Menengah Pertama (6–8) + Sekolah Menengah Tinggi (9–12)",
    curriculumName: "Standard Negeri Teras Bersama AS (CCSS) + Sains NGSS + Lembaga Kolej AP",
    flagshipExams: ["Pertumbuhan NWEA MAP", "SAT / ACT", "Peperiksaan AP"],
    privacyRegulation: "COPPA & FERPA AS (Kebenaran Ibu Bapa Boleh Disahkan <13 Tahun)",
  },
};

const REGION_ZH_CN_PROFILE: Record<RegionCode, Omit<LocalizedRegionProfile, "name">> = {
  CN: {
    labelWithSystem: "中国大陆（六三/五四制）",
    schoolSystem: "小学6 + 初中3 + 高中3（兼容上海/山东五四制）",
    curriculumName: "教育部 2022 义务教育课标 & 2017/2020 普通高中课标",
    flagshipExams: ["中考", "新高考（3+1+2 / 3+3）"],
    privacyRegulation: "PIPL（《个人信息保护法》未成年人专章）",
  },
  HK: {
    labelWithSystem: "中国香港（HKDSE 中英双语）",
    schoolSystem: "小学 P1–P6 + 中学 S1–S6（初3 + 高3）",
    curriculumName: "香港教育局（EDB）课程指引（EMI / CMI 双轨）",
    flagshipExams: ["小六呈分试", "HKDSE（香港中学文凭试）"],
    privacyRegulation: "PDPO（香港《个人资料（私隐）条例》）",
  },
  TW: {
    labelWithSystem: "中国台湾（十二年国教 108 课纲）",
    schoolSystem: "国小6 + 国中3 + 高中3",
    curriculumName: "十二年国民基本教育课程纲要（108 课纲）",
    flagshipExams: ["国中教育会考", "大学学测（GSAT）", "分科测验"],
    privacyRegulation: "PDPA（《个人资料保护法》）",
  },
  SG: {
    labelWithSystem: "新加坡（MOE 国家课标）",
    schoolSystem: "小学 P1–P6 + 中学 Sec 1–4（SBB 分级）+ 初院 JC 1–2",
    curriculumName: "新加坡教育部课标（CPA 条形建模 + O/A-Level）",
    flagshipExams: ["PSLE 小六会考", "GCE O-Level", "新加坡剑桥 GCE A-Level"],
    privacyRegulation: "新加坡 PDPA（儿童个人数据指引）",
  },
  MY: {
    labelWithSystem: "马来西亚（KSSR / KSSM / 独中统考）",
    schoolSystem: "小学 1–6 年级 + 中学 Form 1–5（DLP 双语）+ 中六 / 独中",
    curriculumName: "马来西亚教育部 KSSR & KSSM 课标（DLP 双语）+ 华文独中统考",
    flagshipExams: ["UASA", "SPM（马来西亚教育文凭）", "STPM / UEC 统考"],
    privacyRegulation: "马来西亚 PDPA 2010（2024 修订案）",
  },
  JP: {
    labelWithSystem: "日本（文部科学省《学习指导要领》）",
    schoolSystem: "小学校 1–6 年 + 中学校 1–3 年 + 高等学校 1–3 年",
    curriculumName: "日本文部科学省《学习指导要领》",
    flagshipExams: ["中学入试", "高校入试", "大学入学共通测试"],
    privacyRegulation: "日本 APPI（《个人信息保护法》未成年人规定）",
  },
  KR: {
    labelWithSystem: "韩国（2022 修订教育课程）",
    schoolSystem: "小学 1–6 年 + 初中 1–3 年 + 高中 1–3 年（高中学分制）",
    curriculumName: "韩国教育部 2022 修订教育课程成就基准",
    flagshipExams: ["学校内申评价", "大学修学能力试验（CSAT 高考）"],
    privacyRegulation: "韩国 PIPA（《个人信息保护法》未满14岁特例）",
  },
  UK: {
    labelWithSystem: "英国（KS1–KS5 / GCSE / A-Level）",
    schoolSystem: "小学（KS1–KS2, Y1–Y6）+ 中学（KS3–KS4, Y7–Y11）+ 预科（Y12–Y13）",
    curriculumName: "英格兰国家课程（National Curriculum）& GCSE / A-Level",
    flagshipExams: ["KS2 SATs", "GCSE / IGCSE", "A-Level"],
    privacyRegulation: "英国 GDPR 与《适龄设计规范》（Children's Code）",
  },
  US: {
    labelWithSystem: "美国（CCSS / NGSS / AP）",
    schoolSystem: "小学（K–5）+ 初中（6–8）+ 高中（9–12）",
    curriculumName: "美国共同核心州立标准（CCSS）+ NGSS 科学标准 + AP 课程",
    flagshipExams: ["NWEA MAP 成长测评", "SAT / ACT", "AP 大学先修考试"],
    privacyRegulation: "美国 COPPA 与 FERPA（儿童与学生隐私法）",
  },
};

export function getRegionDisplayName(code: RegionCode, locale: LocaleCode): string {
  return REGION_NAME_BY_LOCALE[code]?.[locale] ?? REGION_NAME_BY_LOCALE[code]?.en ?? code;
}

export function getLocalizedRegionProfile(
  reg: RegionMetadata,
  locale: LocaleCode,
  s2tw: (s: string) => string
): LocalizedRegionProfile {
  const name = getRegionDisplayName(reg.code, locale);

  if (locale === "ja") {
    return { name, ...REGION_JA_PROFILE[reg.code] };
  }
  if (locale === "ko") {
    return { name, ...REGION_KO_PROFILE[reg.code] };
  }
  if (locale === "ms") {
    return { name, ...REGION_MS_PROFILE[reg.code] };
  }
  if (locale === "zh-CN") {
    return { name, ...REGION_ZH_CN_PROFILE[reg.code] };
  }
  if (locale === "zh-TW") {
    if (reg.code === "HK" || reg.code === "TW") {
      return {
        name,
        labelWithSystem: s2tw(reg.nameLocal),
        schoolSystem: s2tw(reg.schoolSystem),
        curriculumName: s2tw(reg.curriculumName),
        flagshipExams: reg.flagshipExams.map(s2tw),
        privacyRegulation: s2tw(reg.privacyRegulation),
      };
    }
    const zhProf = REGION_ZH_CN_PROFILE[reg.code];
    return {
      name,
      labelWithSystem: s2tw(zhProf.labelWithSystem),
      schoolSystem: s2tw(zhProf.schoolSystem),
      curriculumName: s2tw(zhProf.curriculumName),
      flagshipExams: zhProf.flagshipExams.map(s2tw),
      privacyRegulation: s2tw(zhProf.privacyRegulation),
    };
  }

  return {
    name,
    ...REGION_EN_PROFILE[reg.code],
  };
}

export function getLocalizedGradeLabel(
  reg: RegionMetadata | undefined,
  grade: number | null | undefined,
  locale: LocaleCode,
  s2tw: (s: string) => string
): string {
  const g = Math.max(1, Math.min(12, grade ?? 9));
  if (!reg) return `G${g}`;
  const raw = reg.gradeLabels[g] ?? `Grade ${g}`;

  // 1. Simplified Chinese UI: never leak Hangul, Kana, or Traditional-only glyphs!
  if (locale === "zh-CN") {
    if (reg.code === "CN" || reg.code === "SG" || reg.code === "MY" || reg.code === "UK" || reg.code === "US") {
      return raw;
    }
    if (reg.code === "HK") {
      return g <= 6 ? `小${g} (P${g})` : `中${g - 6} (S${g - 6})`;
    }
    if (reg.code === "TW") {
      if (g <= 6) return `国小${g}年级`;
      if (g <= 9) return `国中${g}年级`;
      return `高${["一", "二", "三"][g - 10] ?? g - 9}`;
    }
    if (reg.code === "JP") {
      if (g <= 6) return `小学${g}年 (JP 小${g})`;
      if (g <= 9) return `中学${g - 6}年 (JP 中${g - 6})`;
      return `高校${g - 9}年 (JP 高${g - 9})`;
    }
    if (reg.code === "KR") {
      if (g <= 6) return `韩国小${g} (KR E${g})`;
      if (g <= 9) return `韩国中${g - 6} (KR M${g - 6})`;
      return `韩国高${g - 9} (KR H${g - 9})`;
    }
    return raw;
  }

  // 2. Traditional Chinese UI: never corrupt JP Kana/Kanji or leak raw KR Hangul!
  if (locale === "zh-TW") {
    if (reg.code === "HK" || reg.code === "TW" || reg.code === "SG" || reg.code === "MY" || reg.code === "UK" || reg.code === "US") {
      return raw;
    }
    if (reg.code === "CN") {
      return s2tw(raw);
    }
    if (reg.code === "JP") {
      if (g <= 6) return `日本小${g}`;
      if (g <= 9) return `日本中${g - 6}`;
      return `日本高${g - 9}`;
    }
    if (reg.code === "KR") {
      if (g <= 6) return `韓國小${g}`;
      if (g <= 9) return `韓國中${g - 6}`;
      return `韓國高${g - 9}`;
    }
    return s2tw(raw);
  }

  // 3. Native JP / KR passthrough when viewing own region
  if (locale === "ja" && reg.code === "JP") return raw;
  if (locale === "ko" && reg.code === "KR") return raw;

  // 4. For English, Malay, Japanese (non-JP), Korean (non-KR): ensure zero Chinese/foreign scripts leak
  if (reg.code === "SG" || reg.code === "UK" || reg.code === "US") {
    return raw;
  }
  if (reg.code === "MY") {
    if (g <= 6) return `Tahun ${g} (P${g})`;
    if (g <= 11) return `Form ${g - 6} (Tingkatan ${g - 6})`;
    return "Form 6 (STPM / Pre-U)";
  }
  if (reg.code === "HK") {
    return g <= 6 ? `Primary ${g} (P${g})` : `Secondary ${g - 6} (S${g - 6})`;
  }
  if (reg.code === "TW") {
    if (locale === "ja") return g <= 6 ? `台湾 小${g}` : g <= 9 ? `台湾 中${g - 6}` : `台湾 高${g - 9}`;
    if (locale === "ko") return g <= 6 ? `대만 초${g}` : g <= 9 ? `대만 중${g - 6}` : `대만 고${g - 9}`;
    if (locale === "ms") return g <= 6 ? `Rendah G${g}` : g <= 9 ? `Menengah Rendah G${g}` : `Menengah Atas G${g}`;
    if (g <= 6) return `Elementary G${g}`;
    if (g <= 9) return `Junior High G${g}`;
    return `Senior High G${g}`;
  }
  if (reg.code === "JP") {
    if (locale === "ko") return g <= 6 ? `일본 초${g}` : g <= 9 ? `일본 중${g - 6}` : `일본 고${g - 9}`;
    if (locale === "ms") return g <= 6 ? `Rendah ${g} (JP P${g})` : g <= 9 ? `Menengah Rendah ${g - 6} (JP JHS ${g - 6})` : `Menengah Atas ${g - 9} (JP SHS ${g - 9})`;
    if (g <= 6) return `Elementary ${g} (JP P${g})`;
    if (g <= 9) return `Lower Sec ${g - 6} (JP JHS ${g - 6})`;
    return `Upper Sec ${g - 9} (JP SHS ${g - 9})`;
  }
  if (reg.code === "KR") {
    if (locale === "ja") return g <= 6 ? `韓国 小${g}` : g <= 9 ? `韓国 中${g - 6}` : `韓国 高${g - 9}`;
    if (locale === "ms") return g <= 6 ? `Rendah ${g} (KR E${g})` : g <= 9 ? `Menengah ${g - 6} (KR M${g - 6})` : `Menengah Atas ${g - 9} (KR H${g - 9})`;
    if (g <= 6) return `Elementary ${g} (KR E${g})`;
    if (g <= 9) return `Middle ${g - 6} (KR M${g - 6})`;
    return `High ${g - 9} (KR H${g - 9})`;
  }
  // CN in non-Chinese locale
  if (locale === "ja") return g <= 6 ? `中国 小${g}` : g <= 9 ? `中国 中${g - 6}` : `中国 高${g - 9}`;
  if (locale === "ko") return g <= 6 ? `중국 초${g}` : g <= 9 ? `중국 중${g - 6}` : `중국 고${g - 9}`;
  if (locale === "ms") return `Gred ${g} (CN G${g})`;
  return `Grade ${g} (CN G${g})`;
}

/**
 * Clean multilingual display overrides for seeded demo personas, classrooms, assignments, and study pacts
 * so switching UI language updates demo records with zero leftover Simplified Chinese or English leak!
 */
export const SEED_USER_I18N: Record<
  string,
  {
    name: Record<LocaleCode, string>;
    track: Record<LocaleCode, string>;
  }
> = {
  stu_leo: {
    name: {
      "zh-CN": "林小宇 Leo Lin",
      "zh-TW": "林小宇 Leo Lin",
      en: "Leo Lin",
      ja: "レオ・リン (Leo Lin)",
      ko: "레오 린 (Leo Lin)",
      ms: "Leo Lin",
    },
    track: {
      "zh-CN": "人教版初三（拟衔接香港 HKDSE 双语班）",
      "zh-TW": "九年級（擬銜接香港 HKDSE 雙語班）",
      en: "Grade 9 STEM Track (Bridging to HKDSE Bilingual)",
      ja: "中学3年（香港 HKDSE バイリンガル進学準備）",
      ko: "중학교 3학년 (홍콩 HKDSE 이중언어 진학 과정)",
      ms: "Gred 9 STEM (Peralihan ke Dwibahasa HKDSE)",
    },
  },
  stu_mia: {
    name: {
      "zh-CN": "林小朵 Mia Lin",
      "zh-TW": "林小朵 Mia Lin",
      en: "Mia Lin",
      ja: "ミア・リン (Mia Lin)",
      ko: "미아 린 (Mia Lin)",
      ms: "Mia Lin",
    },
    track: {
      "zh-CN": "新加坡小学五年级（CPA 条形建模强化）",
      "zh-TW": "新加坡小學五年級（CPA 條形建模強化）",
      en: "Singapore Primary 5 (MOE CPA Bar Modeling Track)",
      ja: "シンガポール小学5年（MOE バーモデル重点コース）",
      ko: "싱가포르 초등 5학년 (MOE 막대모델 심화 과정)",
      ms: "Darjah 5 Singapura (Model Bar CPA MOE)",
    },
  },
  stu_chloe: {
    name: {
      "zh-CN": "陈思涵 Chloe Chan",
      "zh-TW": "陳思涵 Chloe Chan",
      en: "Chloe Chan",
      ja: "クロエ・チャン (Chloe Chan)",
      ko: "클로이 찬 (Chloe Chan)",
      ms: "Chloe Chan",
    },
    track: {
      "zh-CN": "香港中三 S3（EMI 英文中学双语）",
      "zh-TW": "香港中三 S3（EMI 英文中學雙語）",
      en: "Hong Kong Secondary 3 (EMI Bilingual Stream)",
      ja: "香港 中学3年 S3（EMI 英語中学コース）",
      ko: "홍콩 중3 S3 (EMI 영어중학교 이중언어반)",
      ms: "Menengah 3 Hong Kong S3 (Aliran Dwibahasa EMI)",
    },
  },
  stu_mei: {
    name: {
      "zh-CN": "陈美玲 Mei Tan",
      "zh-TW": "陳美玲 Mei Tan",
      en: "Mei Tan",
      ja: "メイ・タン (Mei Tan)",
      ko: "메이 탄 (Mei Tan)",
      ms: "Mei Tan",
    },
    track: {
      "zh-CN": "新加坡中三 Sec 3（G3 E-Math & A-Math）",
      "zh-TW": "新加坡中三 Sec 3（G3 E-Math & A-Math）",
      en: "Singapore Sec 3 (G3 E-Math & A-Math)",
      ja: "シンガポール中学3年 Sec 3（E-Math / A-Math）",
      ko: "싱가포르 중3 Sec 3 (G3 E-Math & A-Math)",
      ms: "Menengah 3 Singapura Sec 3 (G3 E-Math & A-Math)",
    },
  },
  stu_kenta: {
    name: {
      "zh-CN": "佐藤健太 Kenta Sato",
      "zh-TW": "佐藤健太 Kenta Sato",
      en: "Kenta Sato",
      ja: "佐藤 健太 (Kenta Sato)",
      ko: "사토 켄타 (Kenta Sato)",
      ms: "Kenta Sato",
    },
    track: {
      "zh-CN": "日本中学三年级（高校入试对策）",
      "zh-TW": "日本中學三年級（高校入試對策）",
      en: "Japan Junior High 3 (High School Entrance Prep)",
      ja: "日本 中学3年生（高校入試対策コース）",
      ko: "일본 중학교 3학년 (고교 입시 대비반)",
      ms: "Menengah Rendah 3 Jepun (Persediaan Kemasukan Sekolah Menengah Atas Jepun)",
    },
  },
  stu_minjun: {
    name: {
      "zh-CN": "金民俊 Min-jun Kim",
      "zh-TW": "金民俊 Min-jun Kim",
      en: "Min-jun Kim",
      ja: "キム・ミンジュン (Min-jun Kim)",
      ko: "김민준 (Min-jun Kim)",
      ms: "Min-jun Kim",
    },
    track: {
      "zh-CN": "韩国初中三年级（2022 修订教育课程）",
      "zh-TW": "韓國國中三年級（2022 修訂教育課程）",
      en: "South Korea Middle School 3 (2022 Revised Curriculum)",
      ja: "韓国 中学校3年生（2022 改訂教育課程）",
      ko: "대한민국 중학교 3학년 (2022 개정 교육과정)",
      ms: "Sekolah Menengah 3 Korea Selatan (Kurikulum Semakan 2022)",
    },
  },
  stu_aryan: {
    name: {
      "zh-CN": "阿利安·林 Aryan Lim",
      "zh-TW": "阿利安·林 Aryan Lim",
      en: "Aryan Lim",
      ja: "アリアン・リム (Aryan Lim)",
      ko: "아리안 림 (Aryan Lim)",
      ms: "Aryan Lim",
    },
    track: {
      "zh-CN": "马来西亚中三 Tingkatan 3（KSSM DLP 双语课程）",
      "zh-TW": "馬來西亞中三 Tingkatan 3（KSSM DLP 雙語課程）",
      en: "Malaysia Form 3 (KSSM Dual Language Programme)",
      ja: "マレーシア中等3年 Form 3（KSSM DLP 二言語課程）",
      ko: "말레이시아 중3 Form 3 (KSSM DLP 이중언어 과정)",
      ms: "Tingkatan 3 Malaysia (Program Dwibahasa KSSM DLP)",
    },
  },
  stu_amir: {
    name: {
      "zh-CN": "阿米尔 Amir Razak",
      "zh-TW": "阿米爾 Amir Razak",
      en: "Amir Razak",
      ja: "アミール・ラザク (Amir Razak)",
      ko: "아미르 라자크 (Amir Razak)",
      ms: "Amir Razak",
    },
    track: {
      "zh-CN": "马来西亚中三 Tingkatan 3（KSSM DLP 双语课程）",
      "zh-TW": "馬來西亞中三 Tingkatan 3（KSSM DLP 雙語課程）",
      en: "Malaysia Form 3 (KSSM Dual Language Programme)",
      ja: "マレーシア中等3年 Form 3（KSSM DLP 二言語課程）",
      ko: "말레이시아 중3 Form 3 (KSSM DLP 이중언어 과정)",
      ms: "Tingkatan 3 Malaysia (Program Dwibahasa KSSM DLP)",
    },
  },
  stu_harry: {
    name: {
      "zh-CN": "哈里·克拉克 Harry Clarke",
      "zh-TW": "哈里·克拉克 Harry Clarke",
      en: "Harry Clarke",
      ja: "ハリー・クラーク (Harry Clarke)",
      ko: "해리 클라크 (Harry Clarke)",
      ms: "Harry Clarke",
    },
    track: {
      "zh-CN": "英国 Year 10（GCSE Higher Tier 理科）",
      "zh-TW": "英國 Year 10（GCSE Higher Tier 理科）",
      en: "UK Year 10 (GCSE Higher Tier Mathematics & Physics)",
      ja: "英国 Year 10（GCSE Higher Tier 数学・物理）",
      ko: "영국 Year 10 (GCSE Higher Tier 수학·물리)",
      ms: "UK Tahun 10 (GCSE Aras Tinggi Matematik & Fizik)",
    },
  },
  stu_emma: {
    name: {
      "zh-CN": "艾玛·戴维斯 Emma Davis",
      "zh-TW": "艾瑪·戴維斯 Emma Davis",
      en: "Emma Davis",
      ja: "エマ・デイビス (Emma Davis)",
      ko: "엠마 데이비스 (Emma Davis)",
      ms: "Emma Davis",
    },
    track: {
      "zh-CN": "美国九年级（CCSS Algebra 1 / NGSS）",
      "zh-TW": "美國九年級（CCSS Algebra 1 / NGSS）",
      en: "US Grade 9 (CCSS Honors Algebra 1 & NGSS Physical Science)",
      ja: "米国 Grade 9（CCSS Algebra 1・NGSS 物理科学）",
      ko: "미국 9학년 (CCSS 대수 1 & NGSS 물리과학)",
      ms: "Gred 9 AS (CCSS Algebra 1 & Sains Fizikal NGSS)",
    },
  },
  tch_wang: {
    name: {
      "zh-CN": "王知行老师 Ms. Evelyn Wang",
      "zh-TW": "王知行老師 Ms. Evelyn Wang",
      en: "Ms. Evelyn Wang",
      ja: "エヴリン・ワン先生 (Ms. Evelyn Wang)",
      ko: "에블린 왕 선생님 (Ms. Evelyn Wang)",
      ms: "Cikgu Evelyn Wang",
    },
    track: {
      "zh-CN": "九年级数理融合教研组长（跨区域双语班）",
      "zh-TW": "九年級數理融合教研組長（跨區域雙語班）",
      en: "Grade 9 STEM Lead Teacher (Global Cross-Curriculum Cohort)",
      ja: "中学3年 理数統合主任教員（国際カリキュラムクラス）",
      ko: "9학년 융합수리 수석교사 (글로벌 교육과정 반)",
      ms: "Ketua Guru STEM Gred 9 (Kohort Kurikulum Global)",
    },
  },
  par_lin: {
    name: {
      "zh-CN": "林远航（小宇 & 小朵爸爸）",
      "zh-TW": "林遠航（小宇 & 小朵爸爸）",
      en: "Alan Lin (Parent of Leo & Mia)",
      ja: "アラン・リン（Leo & Mia 保護者）",
      ko: "앨런 린 (Leo & Mia 학부모)",
      ms: "Alan Lin (Ibu Bapa Leo & Mia)",
    },
    track: {
      "zh-CN": "关注双孩数理思维与跨学制升学衔接",
      "zh-TW": "關注雙孩數理思維與跨學制升學銜接",
      en: "Supporting STEM mastery & cross-region school transition",
      ja: "きょうだいの理数思考と国際進学移行をサポート",
      ko: "남매의 수리 사고력 및 글로벌 진학 연계 지원",
      ms: "Menyokong penguasaan STEM & peralihan sekolah antarabangsa",
    },
  },
};

export const SEED_CLASSROOM_I18N: Record<string, Record<LocaleCode, string>> = {
  cls_global_g9: {
    "zh-CN": "G9 全球多学制数理融合实验班 (9A)",
    "zh-TW": "G9 全球多學制數理融合實驗班 (9A)",
    en: "G9 Global Cross-Curriculum STEM Experimental Cohort (9A)",
    ja: "G9 グローバル複数カリキュラム理数統合実験クラス (9A)",
    ko: "G9 글로벌 다학제 융합수리 실험반 (9A)",
    ms: "Kohort Eksperimen STEM Merentas Kurikulum Global G9 (9A)",
  },
};

export const SEED_RELATIONSHIP_I18N: Record<string, Record<LocaleCode, string>> = {
  stu_leo: {
    "zh-CN": "长子 · 初三 G9（拟衔接 HKDSE）",
    "zh-TW": "長子 · 九年級 G9（擬銜接 HKDSE）",
    en: "Son · Grade 9 (Bridging to HKDSE)",
    ja: "長男・中3 G9（HKDSE 進学準備）",
    ko: "장남 · 중3 G9 (HKDSE 진학 연계)",
    ms: "Anak Lelaki · Gred 9 (Peralihan ke HKDSE)",
  },
  stu_mia: {
    "zh-CN": "幼女 · 小五 P5（新加坡条形建模在读）",
    "zh-TW": "幼女 · 小五 P5（新加坡條形建模在讀）",
    en: "Daughter · Primary 5 (Singapore CPA Track)",
    ja: "長女・小5 P5（シンガポール CPA 在籍）",
    ko: "장녀 · 초5 P5 (싱가포르 CPA 과정 재학)",
    ms: "Anak Perempuan · Darjah 5 P5 (Aliran CPA Singapura)",
  },
};

export const SEED_ASSIGNMENT_I18N: Record<string, Record<LocaleCode, string>> = {
  asg_foundational_bridge: {
    "zh-CN": "【靶向补基包】攻克分式方程倒数变形 → 打通物理并联欧姆定律",
    "zh-TW": "【靶向補基包】攻克分式方程倒數變形 → 打通物理並聯歐姆定律",
    en: "[Foundational Pack] Rational Reciprocal Equations → Parallel Ohm's Law",
    ja: "【基礎補強パック】分数方程式の逆数変形 → 並列回路のオームの法則",
    ko: "[기초 보강 팩] 분수방정식 역수 변형 → 병렬회로 옴의 법칙",
    ms: "[Pek Asas] Persamaan Salingan Nisbah → Hukum Ohm Selari",
  },
  asg_standard_parabola: {
    "zh-CN": "【稳固进阶包】二次函数顶点式对称轴与动能定理综合演练",
    "zh-TW": "【穩固進階包】二次函數頂點式對稱軸與動能定理綜合演練",
    en: "[Core Consolidation] Parabola Vertex Form & Work-Kinetic Energy Practice",
    ja: "【標準定着パック】二次関数の頂点形と仕事・運動エネルギー定理",
    ko: "[핵심 다지기 팩] 이차함수 꼭짓점 식과 일·운동에너지 정리",
    ms: "[Pek Teras] Bentuk Verteks Parabola & Teorem Kerja-Tenaga Kinetik",
  },
  asg_challenge_calc: {
    "zh-CN": "【竞赛/A-Math 拔高包】多项式导数切线斜率与极值先修探究",
    "zh-TW": "【競賽/A-Math 拔高包】多項式導數切線斜率與極值先修探究",
    en: "[Challenge / A-Math] Polynomial Derivatives, Tangent Slopes & Extrema",
    ja: "【発展チャレンジ】多項式の導関数・接線の傾きと極値探究",
    ko: "[심화 챌린지] 다항함수 미분계수·접선의 기울기와 극값 탐구",
    ms: "[Pek Cabaran] Terbitan Polinomial, Kecerunan Tangen & Ekstremum",
  },
};

export const SEED_CUSTOM_QUESTION_EXPL_EN: Record<string, string> = {
  csq_ohm_bridge_1:
    "Compute parallel equivalent resistance first: $\\frac{1}{R_{\\text{eq}}} = \\frac{1}{6} + \\frac{1}{12} = \\frac{1}{4} \\Rightarrow R_{\\text{eq}} = 4\\,\\Omega$; then $I = \\frac{12}{4} = 3\\,\\text{A}$ (Option A).",
};

export const SEED_CUSTOM_QUESTION_EXPL_I18N: Record<string, Record<LocaleCode, string>> = {
  csq_ohm_bridge_1: {
    "zh-CN":
      "先求并联等效电阻：$\\frac{1}{R_{\\text{eq}}} = \\frac{1}{6} + \\frac{1}{12} = \\frac{1}{4} \\Rightarrow R_{\\text{eq}} = 4\\,\\Omega$；再由欧姆定律得 $I = \\frac{12}{4} = 3\\,\\text{A}$（选 A）。",
    "zh-TW":
      "先求並聯等效電阻：$\\frac{1}{R_{\\text{eq}}} = \\frac{1}{6} + \\frac{1}{12} = \\frac{1}{4} \\Rightarrow R_{\\text{eq}} = 4\\,\\Omega$；再由歐姆定律得 $I = \\frac{12}{4} = 3\\,\\text{A}$（選 A）。",
    en: SEED_CUSTOM_QUESTION_EXPL_EN.csq_ohm_bridge_1,
    ja: "まず並列合成抵抗を求めます：$\\frac{1}{R_{\\text{eq}}} = \\frac{1}{6} + \\frac{1}{12} = \\frac{1}{4} \\Rightarrow R_{\\text{eq}} = 4\\,\\Omega$。次にオームの法則より $I = \\frac{12}{4} = 3\\,\\text{A}$ となります（選択肢 A）。",
    ko: "먼저 병렬 등가저항을 구합니다: $\\frac{1}{R_{\\text{eq}}} = \\frac{1}{6} + \\frac{1}{12} = \\frac{1}{4} \\Rightarrow R_{\\text{eq}} = 4\\,\\Omega$. 이어서 옴의 법칙으로 $I = \\frac{12}{4} = 3\\,\\text{A}$를 얻습니다 (선택지 A).",
    ms: "Kira rintangan setara selari dahulu: $\\frac{1}{R_{\\text{eq}}} = \\frac{1}{6} + \\frac{1}{12} = \\frac{1}{4} \\Rightarrow R_{\\text{eq}} = 4\\,\\Omega$; kemudian $I = \\frac{12}{4} = 3\\,\\text{A}$ (Pilihan A).",
  },
};

export const SEED_AUDIT_PREVIEW_EN: Record<string, string> = {
  pal_seed_1:
    "Hi, I study at [REDACTED_SCHOOL] and my name is [REDACTED_NAME]. How do I find a common denominator for 1/R = 1/6 + 1/12?",
  pal_seed_2:
    "[REDACTED_NAME] (+65 [REDACTED_PHONE]) Capture note: Bar model total S$120, find 3/5...",
};

export const SEED_AUDIT_PREVIEW_I18N: Record<string, Record<LocaleCode, string>> = {
  pal_seed_1: {
    "zh-CN":
      "老师您好，我在 [REDACTED_SCHOOL] 就读，我是 [REDACTED_NAME]，请问 1/R = 1/6 + 1/12 该如何通分？",
    "zh-TW":
      "老師您好，我在 [REDACTED_SCHOOL] 就讀，我是 [REDACTED_NAME]，請問 1/R = 1/6 + 1/12 該如何通分？",
    en: SEED_AUDIT_PREVIEW_EN.pal_seed_1,
    ja: "こんにちは、[REDACTED_SCHOOL] に通う [REDACTED_NAME] です。1/R = 1/6 + 1/12 はどのように通分すればよいですか？",
    ko: "안녕하세요, [REDACTED_SCHOOL]에 다니는 [REDACTED_NAME]입니다. 1/R = 1/6 + 1/12는 어떻게 통분하나요?",
    ms: "Helo, saya belajar di [REDACTED_SCHOOL] dan nama saya [REDACTED_NAME]. Bagaimanakah cara mencari penyebut sepunya bagi 1/R = 1/6 + 1/12?",
  },
  pal_seed_2: {
    "zh-CN":
      "[REDACTED_NAME]（+65 [REDACTED_PHONE]）录题备注：条形建模总量 S$120，求占 3/5 的部分…",
    "zh-TW":
      "[REDACTED_NAME]（+65 [REDACTED_PHONE]）錄題備註：條形建模總量 S$120，求佔 3/5 的部分…",
    en: SEED_AUDIT_PREVIEW_EN.pal_seed_2,
    ja: "[REDACTED_NAME]（+65 [REDACTED_PHONE]）記録メモ：バーモデル合計 S$120 のうち 3/5 を求める…",
    ko: "[REDACTED_NAME] (+65 [REDACTED_PHONE]) 오답 메모: 막대모델 전체 S$120 중 3/5 구하기...",
    ms: "[REDACTED_NAME] (+65 [REDACTED_PHONE]) Nota rakaman: Jumlah model bar S$120, cari 3/5...",
  },
};

export const SEED_PACT_REWARD_I18N: Record<string, Record<LocaleCode, string>> = {
  pact_leo: {
    "zh-CN": "周末科学馆电学特展门票 + 自由球场运动 2 小时",
    "zh-TW": "週末科學館電學特展門票 + 自由球場運動 2 小時",
    en: "Weekend Science Museum Electricity Exhibit Ticket + 2 Hours Outdoor Court Sports",
    ja: "週末の科学館「電気特別展」チケット + 屋外コート運動 2時間",
    ko: "주말 과학관 전기 특별전 입장권 + 야외 코트 운동 2시간",
    ms: "Tiket Pameran Khas Elektrik Muzium Sains Hujung Minggu + 2 Jam Sukan Gelanggang Luar",
  },
  pact_mia: {
    "zh-CN": "解锁「新加坡条形建模小达人」勋章 + 周末亲子烘焙时光",
    "zh-TW": "解鎖「新加坡條形建模小達人」勳章 + 週末親子烘焙時光",
    en: "Unlock 'CPA Bar Model Master' Badge + Weekend Family Baking",
    ja: "「バーモデル達人」バッジ獲得 + 週末おやつ作り体験",
    ko: "'막대모델 마스터' 배지 획득 + 주말 가족 베이킹 시간",
    ms: "Buka Lencana 'Pakar Model Bar CPA' + Aktiviti Membakar Keluarga",
  },
};
