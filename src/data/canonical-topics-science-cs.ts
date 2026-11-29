import type { TopicSeedDefinition } from "./canonical-topics-math";

/**
 * Phase 2 Expansion: Multi-Grade Connected Subgraphs for Chemistry (+3 -> 4), Biology (+3 -> 4), and Computing (+3 -> 4)
 */
export const SCIENCE_AND_CS_EXPANSION_TOPICS: TopicSeedDefinition[] = [
  // ==================== CHEMISTRY MULTI-GRADE CHAIN ====================
  {
    id: "mt_chem_atomic_periodic",
    subjectId: "chemistry",
    domain: "Atomic Structure & Periodicity",
    domainI18n: { "zh-CN": "微粒结构与元素周期律", "zh-TW": "原子結構與週期表", en: "Atomic Structure & Periodicity", ja: "原子の構造と周期表", ko: "원자의 구조와 주기율표", ms: "Struktur Atom & Jadual Berkala" },
    cognitiveType: "conceptual",
    baselineGrade: 8,
    centrality: 0.88,
    rootReason: "化学学科微粒观起点：质子数决定元素种类，最外层电子数决定化学性质与得失电子趋势。",
    title: {
      "zh-CN": "原子核外电子排布、质子数与元素周期律",
      "zh-TW": "原子結構、質子數與元素週期律",
      en: "Protons, Valence Electrons & Periodic Trends",
      ja: "原子番号・価電子と周期律",
      ko: "원자 번호·원자가 전자와 주기율",
      ms: "Nombor Proton & Elektron Valens",
    },
    description: {
      "zh-CN": "掌握核电荷数 = 质子数 = 中性原子核外电子数，能由原子序数推导前 20 号元素最外层电子数与离子电荷。",
      en: "Relate atomic number Z to protons and electron shells (2, 8, 8) and predict ion charge from valence electrons.",
    },
    masteryCriteria: [
      { "zh-CN": "明确中性原子失去电子显正电（阳离子），得到电子显负电（阴离子）", en: "Identify cations (losing e⁻ → +) vs anions (gaining e⁻ → -)" },
      { "zh-CN": "熟练运用 2-8-8 分层规则写出前 18 号元素最外层电子数", en: "Determine valence electrons for Z ≤ 18 using 2-8-8 shell filling" },
    ],
    homeCheckPrompt: {
      "zh-CN": "问孩子：钠原子（11号）失去 1 个带负电的电子后，为什么变成带“正电”的 Na⁺ 而不是带负电？",
      en: "Ask: When a neutral sodium atom (Z=11) loses 1 negatively charged electron, why does it become positively charged Na⁺?",
    },
    microLesson: {
      intuition: {
        "zh-CN": "质子像稳坐原子核里的“正电锚”，化学反应从不动质子，只增减外围带负电的电子！少一个负电，正电就多出 +1。",
        en: "Protons stay locked in the nucleus (+Z); losing negative electrons leaves net positive charge!",
      },
      coreFormula: "$Z = N_{\\text{protons}}, \\quad q_{\\text{ion}} = Z - N_{e^-}$",
      steps: [
        {
          title: { "zh-CN": "2-8-8 电子分层速算", en: "2-8-8 Shell Rule" },
          body: { "zh-CN": "第一层最多 2 个，第二层最多 8 个：如 12 号镁 Mg 排布为 2-8-2，易失 2 个电子成 Mg²⁺（核外剩 10 个电子）。", en: "Mg (Z=12) has shells 2-8-2 and loses 2 valence electrons to form Mg²⁺ (10 e⁻)." },
          checkQuestion: { "zh-CN": "13 号铝原子 Al（2-8-3）形成 Al³⁺ 阳离子后，核外还有几个电子？", en: "How many electrons remain in Al³⁺ (Z = 13)?" },
          checkAnswer: "10",
        },
      ],
      misconceptions: [
        {
          tag: "misc_chem_ion_sign_flip",
          label: { "zh-CN": "把“失去电子”误算成电子数增加，或把阳离子正负号弄反", en: "Adding electrons instead of subtracting for a positive cation" },
          wrongPattern: { "zh-CN": "12 号 Mg²⁺ 核外电子数误算成 12 + 2 = 14", en: "Computing electrons in Mg²⁺ (Z=12) as 12 + 2 = 14 instead of 10" },
          remediationTip: { "zh-CN": "电子本身带负电（-1）：显 +2 价代表负电比正电少 2 个，即电子数 = 12 - 2 = 10。", en: "Electrons carry -1 charge; +2 charge means 2 fewer electrons than protons: Z - 2." },
        },
      ],
    },
    generatorKey: "chem_atomic_shells",
    regionalCodeOverrides: {
      CN: { grade: 9, code: "ccs-2022:2.2.1", chapter: "九上 第三单元 物质构成的奥秘：原子的结构", edition: "人教版化学" },
      HK: { grade: 9, code: "HK-EDB-S3-Sci-Atom", chapter: "S3 Junior Secondary Science: Atomic Structure & Ions", edition: "EDB 初中科學" },
      TW: { grade: 8, code: "108-Sci:Aa-IV-4", chapter: "國中八下 原子結構、元素週期性與週期表", edition: "108課綱 自然" },
      SG: { grade: 8, code: "SG-O-Chem-2.1", chapter: "Sec 2/3 Atomic Structure", edition: "MOE Chemistry" },
      MY: { grade: 10, code: "MY-KSSM-Kimia-T4-2.3", chapter: "Form 4 Struktur Atom & Susunan Elektron", edition: "DSKP Kimia" },
      JP: { grade: 9, code: "JP-MEXT-Sci-3B1", chapter: "中3理科 原子の成り立ちとイオン", edition: "学習指導要領" },
      KR: { grade: 8, code: "KR-2022:[9과11-02]", chapter: "중2 물질의 구성: 원자·주기율표와 이온", edition: "2022 개정 과학과" },
      UK: { grade: 9, code: "UK-NC-KS3-Chem-Atom", chapter: "KS3 Atoms, Elements & Periodic Table", edition: "England NC KS3" },
      US: { grade: 8, code: "NGSS.MS-PS1-1", chapter: "Atomic Composition & Valence Electrons", edition: "NGSS Chemistry" },
    },
  },
  {
    id: "mt_chem_bonding_formula",
    subjectId: "chemistry",
    domain: "Chemical Bonding & Formulas",
    domainI18n: { "zh-CN": "化合价与化学式", "zh-TW": "化學鍵與化學式", en: "Oxidation States & Chemical Formulas", ja: "化学式とイオン結合", ko: "화학식과 이온 결합", ms: "Formula Kimia & Ikatan" },
    cognitiveType: "procedural",
    baselineGrade: 9,
    centrality: 0.85,
    title: {
      "zh-CN": "化合价代数和为零法则与化合物化学式推断",
      "zh-TW": "氧化數代數和為零與化學式推斷",
      en: "Zero-Sum Oxidation Rule & Chemical Formula Writing",
      ja: "酸化数の和ゼロ則と化学式",
      ko: "산화수 합 0 법칙과 화학식 작성",
      ms: "Nombor Pengoksidaan & Formula Kimia",
    },
    description: {
      "zh-CN": "利用化合物中各元素正负化合价代数和为 0，反求未知中心元素化合价并正确书写离子化合物角标。",
      en: "Use the zero-sum charge/oxidation rule to determine unknown oxidation states and balance ionic subscripts.",
    },
    masteryCriteria: [
      { "zh-CN": "熟练记住 H(+1)、O(-2) 基准价态，列一次方程求含氧酸根中心元素化合价", en: "Solve for unknown central atom oxidation state using H(+1) and O(-2)" },
    ],
    homeCheckPrompt: {
      "zh-CN": "问孩子：碳酸钙 CaCO₃ 整体不带电，已知 Ca 是 +2、每个 O 是 -2，中间那个 C 是正几价？",
      en: "Ask: Since CaCO₃ is neutral overall, with Ca = +2 and three O = -2 each, what charge/state balances C?",
    },
    microLesson: {
      intuition: {
        "zh-CN": "电中性化合物就像完美配平的账本：所有正价总收入 + 所有负价总支出 = 0！",
        en: "Every neutral compound is a balanced ledger: sum of all positive and negative oxidation states equals 0.",
      },
      coreFormula: "$\\sum n_i \\cdot v_i = 0 \\quad (\\text{neutral compound})$",
      steps: [
        {
          title: { "zh-CN": "列零和方程求未知价态", en: "Set Up the Zero-Sum Equation" },
          body: { "zh-CN": "例如求 KMnO₄ 中 Mn 的化合价：(+1) + x + 4×(-2) = 0 ⇒ x = +7。", en: "In KMnO₄: (+1) + x + 4(-2) = 0 ⇒ x = +7." },
          checkQuestion: { "zh-CN": "在 H₂SO₄ 中（H为+1，O为-2），硫元素 S 的化合价是正几？", en: "Find the oxidation state of S in H₂SO₄ (H=+1, O=-2):" },
          checkAnswer: "6",
          checkAcceptedEquivalents: ["+6", "+6价", "+6價", "6价", "6價"],
        },
      ],
      misconceptions: [
        {
          tag: "misc_chem_valence_ignore_sub",
          label: { "zh-CN": "计算化合价代数和时漏乘原子个数角标", en: "Forgetting to multiply oxygen's -2 state by its subscript" },
          wrongPattern: { "zh-CN": "求 H₂SO₄ 中 S 价态时只算 (+1) + x + (-2) = 0 得 +1", en: "Writing (+1) + x + (-2) = 0 instead of 2(+1) + x + 4(-2) = 0" },
          remediationTip: { "zh-CN": "每个原子都贡献一份电荷，角标是几就必须乘几！", en: "Multiply each element's oxidation state by its atom count subscript." },
        },
      ],
    },
    generatorKey: "chem_valence_formula",
    regionalCodeOverrides: {
      CN: { grade: 9, code: "ccs-2022:2.2.3", chapter: "九上 第四单元 化学式与化合价", edition: "人教版化学" },
      HK: { grade: 9, code: "HK-EDB-S3-Sci-Bond", chapter: "S3 Junior Secondary Science: Ionic Bonding & Chemical Formulae", edition: "EDB 初中科學" },
      TW: { grade: 8, code: "108-Sci:Aa-IV-5", chapter: "國中八下 元素符號、化學式與離子化合物", edition: "108課綱 自然" },
      SG: { grade: 9, code: "SG-O-Chem-3.2", chapter: "Sec 3 Chemical Bonding & Formulae", edition: "MOE Chemistry" },
      MY: { grade: 10, code: "MY-KSSM-Kimia-T4-3.3", chapter: "Form 4 Formula Kimia & Persamaan", edition: "DSKP Kimia" },
      JP: { grade: 10, code: "JP-MEXT-ChemBasic-1B", chapter: "高校化学基礎 イオン結合・化学式と酸化数", edition: "高校学習指導要領" },
      KR: { grade: 9, code: "KR-2022:[9과11-01]", chapter: "중2·중3 원소와 화합물의 화학식 및 이온 결합", edition: "2022 개정 과학과" },
      UK: { grade: 9, code: "UK-NC-KS3-Chem-Formula", chapter: "KS3 Chemical Formulae & Compounds", edition: "England NC KS3" },
      US: { grade: 10, code: "NGSS.HS-PS1-2", chapter: "High School Bonding & Oxidation Numbers", edition: "HS Chemistry" },
    },
  },
  {
    id: "mt_chem_molar_concentration",
    subjectId: "chemistry",
    domain: "Solutions & Quantitative Chemistry",
    domainI18n: { "zh-CN": "物质的量与溶液浓度", "zh-TW": "莫耳濃度與溶液稀釋", en: "Molarity & Solution Dilution", ja: "物質量とモル濃度", ko: "몰 농도와 용액의 희석", ms: "Kemolaran & Pencairan Larutan" },
    cognitiveType: "application",
    baselineGrade: 10,
    centrality: 0.84,
    title: {
      "zh-CN": "物质的量浓度 c = n/V 与溶液稀释溶质守恒",
      "zh-TW": "體積莫耳濃度 c = n/V 與稀釋定律",
      en: "Molar Concentration c = n/V & Dilution Law c₁V₁ = c₂V₂",
      ja: "モル濃度 c = n/V と希釈の法則",
      ko: "몰 농도 c = n/V와 희석 법칙",
      ms: "Kepekatan Molar & Hukum Pencairan",
    },
    description: {
      "zh-CN": "运用 c = n/V（注意 mL 换算为 L）及加水稀释前后溶质物质的量不变 c₁V₁ = c₂V₂ 进行定量计算。",
      en: "Calculate molarity c = n/V (converting mL to L) and apply solute conservation c₁V₁ = c₂V₂ during dilution.",
    },
    masteryCriteria: [
      { "zh-CN": "将体积 mL 除以 1000 换算为 L 后再代入 c = n/V", en: "Convert volume from mL to L before computing c = n/V" },
      { "zh-CN": "区分“加水至 V₂”与“加入 V_水”对应的终态总体积", en: "Apply c₁V₁ = c₂V₂ using final total solution volume V₂" },
    ],
    homeCheckPrompt: {
      "zh-CN": "问孩子：一杯浓果汁加一倍水冲淡到原来的 2 倍体积，里面的纯果汁总量变了吗？浓度变成原来的几分之几？",
      en: "Ask: When you dilute juice with water to double its total volume, does the amount of pure juice change? What happens to concentration?",
    },
    microLesson: {
      intuition: {
        "zh-CN": "加水稀释只增加了溶剂水，溶质微粒一颗没多一颗没少！故溶质总量 n = c₁V₁ = c₂V₂ 恒定守恒。",
        en: "Adding water changes total volume V while solute moles n = cV stay strictly constant: c₁V₁ = c₂V₂.",
      },
      coreFormula: "$c = \\frac{n}{V\\,(\\text{L})} \\; (V > 0), \\qquad c_1 V_1 = c_2 V_2 \\; (n_{\\text{solute}} = \\text{const})$",
      steps: [
        {
          title: { "zh-CN": "稀释比例反比速算", en: "Inverse Scaling in Dilution" },
          body: { "zh-CN": "取 100 mL 2 mol/L 的 NaCl 溶液加水定容至 500 mL：体积扩大 5 倍，浓度变为 2 ÷ 5 = 0.4 mol/L。", en: "Diluting 100 mL of 2 M NaCl to 500 mL scales volume 5×, so c₂ = 2 / 5 = 0.4 mol/L." },
          checkQuestion: { "zh-CN": "将 0.5 mol 溶质配成 250 mL（0.25 L）溶液，物质的量浓度是多少 mol/L？", en: "Dissolve 0.5 mol of solute to make 250 mL (0.25 L) of solution. Find molarity (mol/L):" },
          checkAnswer: "2",
          checkUnit: "mol/L",
          checkAcceptedEquivalents: ["2 mol/L", "2mol/L", "2 M"],
        },
      ],
      misconceptions: [
        {
          tag: "misc_chem_ml_not_liter",
          label: { "zh-CN": "未将毫升 mL 换算为升 L 就直接代入 c = n/V，差 1000 倍", en: "Dividing moles directly by mL instead of L (off by 1000×)" },
          wrongPattern: { "zh-CN": "0.5 mol 溶于 500 mL 算成 0.5 / 500 = 0.001 mol/L", en: "Computing 0.5 mol / 500 mL = 0.001 M instead of 1 M" },
          remediationTip: { "zh-CN": "单位 mol/L 的分母写得清清楚楚是 L！看到 mL 先除以 1000 变成 L。", en: "Always convert mL → L (÷ 1000) before dividing n / V." },
        },
      ],
    },
    generatorKey: "chem_molarity_dilution",
    regionalCodeOverrides: {
      CN: { grade: 10, code: "hcs-2017:B1-2.3", chapter: "高一必修一 物质的量浓度及溶液配制", edition: "人教版高中化学" },
      HK: { grade: 10, code: "HKDSE-Chem-IV", chapter: "S4 Acids & Bases: Molarity & Dilution", edition: "HKDSE Chemistry" },
      TW: { grade: 10, code: "108-Chem:CJb-Vc-3", chapter: "高一必修化學 溶液與體積莫耳濃度", edition: "108課綱 化學" },
      SG: { grade: 9, code: "SG-O-Chem-5.3", chapter: "Sec 3/4 Mole Concept & Stoichiometry", edition: "MOE O-Level Chem" },
      MY: { grade: 10, code: "MY-KSSM-Kimia-T4-6.5", chapter: "Form 4 Kepekatan Larutan Akueus & Pencairan", edition: "DSKP Kimia" },
      JP: { grade: 10, code: "JP-MEXT-ChemBasic-2B", chapter: "高校化学基礎 物質量とモル濃度", edition: "高校学習指導要領" },
      KR: { grade: 11, code: "KR-2022:[12화학04-02]", chapter: "화학 몰 농도와 용액 제조", edition: "2022 개정 화학" },
      UK: { grade: 10, code: "UK-GCSE-Chem-4.3.4", chapter: "GCSE Concentration of Solutions (mol/dm³)", edition: "GCSE Chemistry" },
      US: { grade: 10, code: "AP-Chem-SPQ-3.A", chapter: "Solutions, Molarity & Dilution", edition: "HS / AP Chemistry" },
    },
  },

  // ==================== BIOLOGY MULTI-GRADE CHAIN ====================
  {
    id: "mt_bio_cell_transport",
    subjectId: "biology",
    domain: "Cell Structure & Transport",
    domainI18n: { "zh-CN": "细胞结构与跨膜运输", "zh-TW": "細胞構造與滲透運輸", en: "Cell Organelles & Osmosis", ja: "細胞の構造と浸透", ko: "세포의 구조와 삼투", ms: "Struktur Sel & Osmosis" },
    cognitiveType: "conceptual",
    baselineGrade: 7,
    centrality: 0.85,
    rootReason: "生命科学结构基础起点：细胞膜选择透过性、细胞器能量分工与水分子渗透方向判读。",
    title: {
      "zh-CN": "细胞器功能分工与水分子渗透作用方向判读",
      "zh-TW": "細胞胞器分工與滲透作用",
      en: "Cell Organelles, Diffusion & Osmotic Water Movement",
      ja: "細胞小器官の働きと浸透圧",
      ko: "세포 소기관과 삼투 현상",
      ms: "Organel Sel & Osmosis",
    },
    description: {
      "zh-CN": "区分动植物细胞结构（细胞壁、叶绿体、液泡），掌握水分子顺水势梯度（由低渗透压稀溶液向高渗透压浓溶液）跨膜渗透规律；明确渗透方向取决于溶质微粒摩尔渗透浓度（仅同种溶质可直接比较质量百分比）。",
      en: "Contrast plant/animal organelles and predict water flow across semi-permeable membranes from lower to higher molar osmolarity (note: mass percentages can only be directly compared for the same solute).",
    },
    masteryCriteria: [
      { "zh-CN": "准确判断高渗蔗糖/盐溶液中植物细胞失水（质壁分离）与蒸馏水中吸水膨胀，且知同种溶质下方可直接比较质量分数", en: "Predict plasmolysis in hypertonic solutions vs. turgidity in distilled water, comparing mass % directly only for identical solutes" },
    ],
    homeCheckPrompt: {
      "zh-CN": "问孩子：凉拌黄瓜撒上盐一会儿就会渗出很多水，是盐钻进了细胞，还是细胞里的水往高渗透压的浓盐水方向跑出来了？",
      en: "Ask: When you sprinkle salt on sliced cucumbers and water comes out, which way did water move across the cell membrane and why?",
    },
    microLesson: {
      intuition: {
        "zh-CN": "水分子总是“去稀释溶质微粒更密的那一边”：渗透压取决于单位体积溶质微粒摩尔数（如 NaCl 会电离，不能与蔗糖直接比质量百分比）；当膜内外为同种不透膜溶质（如蔗糖）时，水由低质量分数流向高质量分数！",
        en: "Water moves across a semi-permeable membrane toward higher molar osmolarity (solute particle concentration). Mass percentages (%) can only be compared directly when both sides contain the SAME solute (e.g., sucrose)!",
      },
      coreFormula: "$\\text{Water Flow}: c_{\\text{osm, low}} \\longrightarrow c_{\\text{osm, high}} \\quad (\\text{same solute}: \\%_{\\text{low}} \\to \\%_{\\text{high}})$",
      steps: [
        {
          title: { "zh-CN": "同种溶质（蔗糖）下比较膜内外质量百分比", en: "Compare Inside vs. Outside % for the Same Solute (Sucrose)" },
          body: { "zh-CN": "马铃薯细胞液相当于 2% 蔗糖溶液，放入 10% 浓蔗糖溶液中 → 外界蔗糖浓度更高 → 水向细胞外流失，细胞条质量减小。（注意：因不同溶质摩尔质量与电离度不同，质量百分比仅限同种溶质直接比较！）", en: "If potato cell sap is equivalent to 2% sucrose and external sucrose is 10%, water exits the cell and strip mass decreases. (Only compare mass % directly for the same solute!)" },
          checkQuestion: { "zh-CN": "将细胞液相当于 8% 蔗糖溶液的马铃薯条放入 2% 的稀蔗糖溶液中，马铃薯条质量会增加（填1）还是减小（填2）？", en: "Potato strips (8% sucrose-equivalent cell sap) are placed in a 2% dilute sucrose solution. Does strip mass increase (1) or decrease (2)?" },
          checkAnswer: "1",
        },
      ],
      misconceptions: [
        {
          tag: "misc_bio_osmosis_reverse",
          label: { "zh-CN": "混淆“溶质扩散方向”与“水分子渗透方向”，或将不同溶质（如食盐与蔗糖）直接按质量百分比比大小", en: "Reversing osmotic water direction (high solute → low solute) or comparing mass % across different solutes" },
          wrongPattern: { "zh-CN": "认为 10% 浓蔗糖溶液浓度高，所以水会流进 2% 蔗糖等效细胞液里", en: "Claiming water flows from a 10% sucrose solution into a 2% sucrose-equivalent cell" },
          remediationTip: { "zh-CN": "同为蔗糖溶液时，10% 浓蔗糖水分子占比更低、渗透压更高，水必然从 2% 稀侧流向 10% 浓侧！", en: "For the same solute (sucrose), 2% has higher water potential than 10%—so water flows from 2% → 10%!" },
        },
      ],
    },
    generatorKey: "bio_osmosis_mass",
    regionalCodeOverrides: {
      CN: { grade: 7, code: "cbs-2022:1.1.2", chapter: "七上 细胞的生活 / 高一必修一 水进出细胞的原理", edition: "人教版生物" },
      HK: { grade: 9, code: "HK-EDB-S3-Sci-Cell", chapter: "S3 Junior Secondary Science: Cells & Osmosis", edition: "EDB 初中科學" },
      TW: { grade: 7, code: "108-Sci:Fc-IV-2", chapter: "國中七上 細胞的構造與物質進出細胞膜（Da-IV-1 / Fc-IV-2）", edition: "108課綱 自然" },
      SG: { grade: 8, code: "SG-O-Bio-2.1", chapter: "Movement of Substances: Diffusion & Osmosis", edition: "MOE Biology" },
      MY: { grade: 10, code: "MY-KSSM-Bio-T4-3.2", chapter: "Form 4 Pergerakan Bahan Merentasi Membran Plasma", edition: "DSKP Biologi" },
      JP: { grade: 10, code: "JP-MEXT-BioBasic-1A", chapter: "高校生物基礎 細胞の構造と浸透現象", edition: "高校学習指導要領" },
      KR: { grade: 10, code: "KR-2022:[10통과1-03-05]", chapter: "고1 통합과학1 생명 시스템과 세포막을 통한 물질 이동(삼투)", edition: "2022 개정 과학과" },
      UK: { grade: 9, code: "UK-NC-KS3-Bio-Cells", chapter: "KS3 Cells & Diffusion/Osmosis", edition: "England NC KS3" },
      US: { grade: 7, code: "NGSS.MS-LS1-2", chapter: "Cell Structure & Membrane Transport", edition: "NGSS Life Science" },
    },
  },
  {
    id: "mt_bio_photosynthesis_resp",
    subjectId: "biology",
    domain: "Metabolism & Bioenergetics",
    domainI18n: { "zh-CN": "光合作用与细胞呼吸", "zh-TW": "光合作用與呼吸作用", en: "Photosynthesis & Cellular Respiration", ja: "光合成と呼吸", ko: "광합성과 세포 호흡", ms: "Fotosintesis & Respirasi Sel" },
    cognitiveType: "reasoning",
    baselineGrade: 9,
    centrality: 0.84,
    title: {
      "zh-CN": "净光合速率、真光合速率与光补偿点定量关系",
      "zh-TW": "光合作用速率與呼吸作用平衡",
      en: "Net vs. Gross Photosynthesis & Light Compensation Point",
      ja: "見かけの光合成速度と真の光合成速度",
      ko: "순광합성량·총광합성량과 보상점",
      ms: "Kadar Fotosintesis Bersih & Titik Pampasan",
    },
    description: {
      "zh-CN": "理解植物光照下同时进行光合作用与细胞呼吸：真光合速率 = 净光合速率（实测 O₂ 释放或 CO₂ 吸收）+ 黑暗呼吸速率。",
      en: "Compute gross photosynthetic rate as measured net gas exchange plus dark cellular respiration rate.",
    },
    masteryCriteria: [
      { "zh-CN": "牢记总（真）光合速率 = 净光合速率 + 呼吸速率，不漏加呼吸消耗量", en: "Apply P_gross = P_net + R_dark accurately" },
    ],
    homeCheckPrompt: {
      "zh-CN": "问孩子：如果一株植物在光照下每小时向外净释放 12 mg 氧气，同时自身呼吸每小时消耗 4 mg 氧气，它的叶绿体每小时实际一共制造了多少 mg 氧气？",
      en: "Ask: If a plant releases 12 mg/h of net O₂ in light while consuming 4 mg/h in respiration, how much O₂ did its chloroplasts actually produce?",
    },
    microLesson: {
      intuition: {
        "zh-CN": "叶绿体像工厂赚钱（真光合），线粒体像全天候花钱（呼吸）：传感器在叶外测到的“净释放 O₂”是扣除自用呼吸后的结余！",
        en: "Measured O₂ release is NET profit after subtracting continuous mitochondrial respiration: Gross = Net + Respiration.",
      },
      coreFormula: "$P_{\\text{gross}} = P_{\\text{net}} + R_{\\text{resp}} \\quad (R_{\\text{resp}} \\ge 0)$",
      steps: [
        {
          title: { "zh-CN": "黑暗测呼吸，光照测净光合", en: "Dark Measures R, Light Measures P_net" },
          body: { "zh-CN": "黑暗中每小时耗氧 5 mg（即 R=5）；光照下每小时净释氧 13 mg（P_net=13），则叶绿体真光合产氧 = 13 + 5 = 18 mg/h。", en: "If dark O₂ uptake R = 5 and light net O₂ release P_net = 13, then P_gross = 13 + 5 = 18." },
          checkQuestion: { "zh-CN": "某植物黑暗下 CO₂ 释放速率为 4 mg/h，光照下 CO₂ 净吸收速率为 11 mg/h，其真光合固定 CO₂ 速率是多少 mg/h？", en: "Dark CO₂ release = 4 mg/h; light net CO₂ uptake = 11 mg/h. Find gross CO₂ fixation (mg/h):" },
          checkAnswer: "15",
          checkUnit: "mg/h",
          checkAcceptedEquivalents: ["15 mg/h", "15mg/h"],
        },
      ],
      misconceptions: [
        {
          tag: "misc_bio_net_minus_resp",
          label: { "zh-CN": "求真光合速率时把呼吸速率减掉（误以为光照下植物停止呼吸）", en: "Subtracting respiration instead of adding it to net photosynthesis" },
          wrongPattern: { "zh-CN": "净释氧 13、呼吸耗氧 5，真光合错算成 13 - 5 = 8", en: "Computing P_gross = 13 - 5 = 8 instead of 13 + 5 = 18" },
          remediationTip: { "zh-CN": "植物白天也一刻不停在呼吸！叶绿体必须先填平呼吸消耗的 5，再往外吐出 13，一共造了 18。", en: "Respiration runs 24/7; chloroplasts must supply R internally PLUS the exported P_net." },
        },
      ],
    },
    generatorKey: "bio_photo_net_gross",
    regionalCodeOverrides: {
      CN: { grade: 8, code: "cbs-2022:2.2.3", chapter: "七下/高一 绿色植物的光合作用与细胞呼吸", edition: "人教版生物" },
      HK: { grade: 10, code: "HKDSE-Bio-III-Photo", chapter: "S4 Photosynthesis & Respiration Gas Exchange", edition: "HKDSE Biology" },
      TW: { grade: 7, code: "108-Sci:Bc-IV-3", chapter: "國中生物 光合作用與呼吸作用的代謝平衡（Bc-IV-2/3）", edition: "108課綱 自然" },
      SG: { grade: 9, code: "SG-O-Bio-6.2", chapter: "Nutrition in Plants & Compensation Point", edition: "MOE Biology" },
      MY: { grade: 11, code: "MY-KSSM-Bio-T5-2.4", chapter: "Form 5 Fotosintesis & Titik Pampasan", edition: "DSKP Biologi" },
      JP: { grade: 10, code: "JP-MEXT-Bio-1B2", chapter: "高校生物 光合成速度・呼吸速度と補償点", edition: "高校学習指導要領" },
      KR: { grade: 10, code: "KR-2022:[12생과01-03]", chapter: "고1·고2 생명과학 물질대사(광합성과 세포 호흡 에너지 전환)", edition: "2022 개정 과학과" },
      UK: { grade: 9, code: "UK-NC-KS3-Bio-Photo", chapter: "KS3 Bioenergetics: Photosynthesis & Cellular Respiration", edition: "England NC KS3" },
      US: { grade: 9, code: "NGSS.HS-LS1-5", chapter: "Photosynthesis & Cellular Energy Cycling", edition: "NGSS Biology" },
    },
  },
  {
    id: "mt_bio_population_ecology",
    subjectId: "biology",
    domain: "Ecology & Energy Flow",
    domainI18n: { "zh-CN": "生态系统与能量流动", "zh-TW": "生態系與能量塔", en: "Trophic Pyramids & 10% Energy Law", ja: "生態系とエネルギーの流れ", ko: "생태계와 에너지 흐름", ms: "Aliran Tenaga Ekosistem" },
    cognitiveType: "modeling",
    baselineGrade: 10,
    centrality: 0.8,
    title: {
      "zh-CN": "食物链营养级与生态金字塔 10%~20% 能量传递效率",
      "zh-TW": "食物鏈營養階層與十分之一定律",
      en: "Food Chains & Trophic Energy Transfer Efficiency (10%–20%)",
      ja: "食物連鎖と栄養段階のエネルギー効率",
      ko: "먹이 사슬과 에너지 전환 효율",
      ms: "Piramid Tenaga & Kecekapan Pemindahan",
    },
    description: {
      "zh-CN": "理解生态系统同化能量（kJ）按单位时间与面积单向流动、逐级递减，掌握林德曼 10%–20% 能量传递效率极值核算，并注意水生浮游植物瞬时现存生物量金字塔可因快速周转而倒置。",
      en: "Model unidirectional assimilated energy flow (kJ per unit area/time) across trophic levels using Lindeman's 10%–20% transfer bounds, noting that aquatic phytoplankton standing-crop biomass pyramids can be inverted due to rapid turnover.",
    },
    masteryCriteria: [
      { "zh-CN": "以同化能量（kJ）为单位核算：已知高营养级同化能量求“至少”需生产者固定能量时选最高效率 20%（除以 0.2），求“至多”选 10%", en: "Compute in assimilated energy (kJ): use 20% transfer for minimum producer energy fixed and 10% for maximum" },
    ],
    homeCheckPrompt: {
      "zh-CN": "问孩子：为什么草原上的草总是成片成片，羊比草少得多，而狼又比羊稀少得多？能量每往上一级去哪儿了？",
      en: "Ask: On a grassland, why is grass abundant, sheep far fewer than grass, and wolves far rarer than sheep? Where does the energy go at each step up?",
    },
    microLesson: {
      intuition: {
        "zh-CN": "每个营养级同化的能量（kJ）中约 80%~90% 通过呼吸散热和未利用流走，仅 10%~20% 流入下一营养级同化量！注意：海洋浮游植物世代短、周转极快，瞬时生物量（kg）金字塔可能上宽下窄倒置，但能量（kJ）金字塔永远正立！",
        en: "Only 10%–20% of assimilated energy (kJ) at one trophic level transfers to the next; 80%–90% is lost as respiratory heat or unassimilated detritus. Note: aquatic phytoplankton standing-crop biomass pyramids can invert due to rapid turnover, but energy pyramids never invert!",
      },
      coreFormula: "$E_{k+1} = \\eta \\cdot E_k \\quad (10\\% \\le \\eta \\le 20\\%, \\; E \\text{ in kJ}\\cdot\\text{m}^{-2}\\cdot\\text{yr}^{-1})$",
      steps: [
        {
          title: { "zh-CN": "“至少需生产者固定能量”用最高效率 20%（每级乘 5）", en: "Minimum Producer Energy Uses 20% Efficiency (×5 per step)" },
          body: { "zh-CN": "草 → 兔 → 鹰：鹰同化增加 1 kJ 能量，至少需兔同化 1 ÷ 20% = 5 kJ，至少需草固定 5 ÷ 20% = 25 kJ。", en: "Grass → Rabbit → Hawk: +1 kJ assimilated by hawks requires at least 1 / 0.2 = 5 kJ from rabbits and 5 / 0.2 = 25 kJ fixed by grass." },
          checkQuestion: { "zh-CN": "在“浮游植物 → 小鱼 → 大鱼”食物链中，大鱼同化获得 2 kJ 能量，按 20% 传递效率计算，至少需要浮游植物固定多少 kJ 能量？", en: "In Phytoplankton → Small Fish → Big Fish, at 20% efficiency, gaining 2 kJ of assimilated energy in Big Fish requires at least how many kJ fixed by phytoplankton?" },
          checkAnswer: "50",
          checkUnit: "kJ",
          checkAcceptedEquivalents: ["50 kJ", "50kJ"],
        },
      ],
      misconceptions: [
        {
          tag: "misc_bio_trophic_wrong_bound",
          label: { "zh-CN": "求“至少需低营养级能量”时误用 10% 而非 20%，或把瞬时现存生物量（kg）等同于年同化能量流（kJ）", en: "Using 10% instead of 20% for minimum producer energy, or conflating standing-crop wet biomass with assimilated energy flow (kJ)" },
          wrongPattern: { "zh-CN": "跨越两级同化 2 kJ，至少需生产者能量错按 10% 算成 200 kJ，或只乘一次 5 得 10 kJ", en: "Multiplying by 10×10 = 100 (200 kJ) instead of 5×5 = 25 (50 kJ) for minimum producer energy" },
          remediationTip: { "zh-CN": "“至少需固定多少能量”代表转化率最高、最省料，所以选上限 20%（每级反推乘 5）！", en: "'Minimum energy input required' corresponds to maximum transfer efficiency (20%, i.e., ×5 per trophic step)." },
        },
      ],
    },
    generatorKey: "bio_trophic_energy",
    regionalCodeOverrides: {
      CN: { grade: 11, code: "cbs-2017:XB2-3.2", chapter: "高中选必二 生态系统的能量流动", edition: "人教版高中生物" },
      HK: { grade: 10, code: "HKDSE-Bio-II-Eco", chapter: "S4 Ecosystems: Energy Flow & Pyramids", edition: "HKDSE Biology" },
      TW: { grade: 7, code: "108-Sci:Bd-IV-1", chapter: "國中七下 生態系的能量流動（十分之一定律）", edition: "108課綱 自然" },
      SG: { grade: 10, code: "SG-O-Bio-15.2", chapter: "Organisms & Environment: Energy Flow", edition: "MOE Biology" },
      MY: { grade: 11, code: "MY-KSSM-Bio-T5-9.1", chapter: "Form 5 Ekosistem & Aliran Tenaga", edition: "DSKP Biologi" },
      JP: { grade: 10, code: "JP-MEXT-BioBasic-4B", chapter: "高校生物基礎 生態系内の物質循環とエネルギーの流れ", edition: "高校学習指導要領" },
      KR: { grade: 11, code: "KR-2022:[12생과01-06]", chapter: "고2 생명과학 생태계의 구조와 에너지 흐름", edition: "2022 개정 과학과" },
      UK: { grade: 10, code: "UK-GCSE-Bio-4.7.4", chapter: "GCSE Trophic Levels & Energy/Biomass Pyramids", edition: "GCSE Biology" },
      US: { grade: 9, code: "NGSS.HS-LS2-4", chapter: "Cycling of Matter & Flow of Energy in Ecosystems", edition: "NGSS Biology" },
    },
  },

  // ==================== COMPUTING & AI MULTI-GRADE CHAIN ====================
  {
    id: "mt_cs_loops_trace",
    subjectId: "computing",
    domain: "Algorithms & Control Flow",
    domainI18n: { "zh-CN": "算法控制流与循环追踪", "zh-TW": "迴圈與演算法追蹤", en: "Control Flow & Loop Tracing", ja: "反復構造と変数トレース", ko: "반복 구조와 변수 추적", ms: "Struktur Kawalan & Gelung" },
    cognitiveType: "procedural",
    baselineGrade: 8,
    centrality: 0.86,
    title: {
      "zh-CN": "分支循环控制流与累加器变量状态表追踪",
      "zh-TW": "條件分支與迴圈變數狀態追蹤",
      en: "Conditionals, For/While Loops & Variable State Tracing",
      ja: "条件分岐・反復処理とトレース表",
      ko: "조건·반복문과 변수 상태 추적",
      ms: "Gelung & Penjejakan Pemboleh Ubah",
    },
    description: {
      "zh-CN": "精准追踪 `for i in range(1, n)` / 步长累加循环中边界条件是否包含终点（左闭右开 vs 闭区间）。",
      en: "Trace accumulator updates across loop iterations and watch inclusive vs exclusive loop bounds.",
    },
    masteryCriteria: [
      { "zh-CN": "在 Python `range(1, n)` 中明确上界 `n` 不包含在内（执行到 `n-1` 停止）", en: "Recognize that `range(1, n)` stops at `n - 1` (half-open interval)" },
    ],
    homeCheckPrompt: {
      "zh-CN": "问孩子：在 Python 里写 `range(1, 5)` 让机器人报数，机器人最后报出的数字是 5 还是 4？",
      en: "Ask: In Python, if a robot counts `for i in range(1, 5)`, is the last number it says 4 or 5?",
    },
    microLesson: {
      intuition: {
        "zh-CN": "Python 的 `range(a, b)` 是“左闭右开”站台：从 `a` 上车，一看到 `b` 站牌立刻下车（不执行 `b`）！",
        en: "`range(a, b)` is half-open `[a, b)`: it starts at `a` and halts right BEFORE reaching `b`.",
      },
      coreFormula: "$\\sum_{i=1}^{n-1} i = \\frac{(n-1)n}{2} \\quad (n \\ge 1, \\; \\text{range}(1, n))$",
      steps: [
        {
          title: { "zh-CN": "画出每轮 i 与 s 的状态行", en: "Write a 2-Row Trace Table (i, s)" },
          body: { "zh-CN": "`s = 0; for i in range(1, 5): s += i` → i 依次取 1, 2, 3, 4，最终 s = 1+2+3+4 = 10。", en: "For `range(1, 5)`, `i` takes 1, 2, 3, 4, giving `s = 10` (not 15!)." },
          checkQuestion: { "zh-CN": "执行 `s = 0; for i in range(1, 6): s += i` 后，s 的最终值是多少？", en: "After `s = 0; for i in range(1, 6): s += i`, what is `s`?" },
          checkAnswer: "15",
        },
      ],
      misconceptions: [
        {
          tag: "misc_cs_off_by_one_range",
          label: { "zh-CN": "差一错误（Off-by-One）：误把 `range(1, n)` 的右端点 `n` 也累加进去", en: "Off-by-one error: including the exclusive stop value `n` in `range(1, n)`" },
          wrongPattern: { "zh-CN": "把 `range(1, 5)` 累加和算成 1+2+3+4+5 = 15", en: "Evaluating sum of `range(1, 5)` as 15 instead of 10" },
          remediationTip: { "zh-CN": "`range(a, b)` 共有 `b - a` 个数，最大只到 `b - 1`！", en: "`range(a, b)` yields `b - a` iterations, ending at `b - 1`." },
        },
      ],
    },
    generatorKey: "cs_loop_trace",
    regionalCodeOverrides: {
      CN: { grade: 8, code: "cit-2022:Alg-8.2", chapter: "《义务教育信息科技》八年级 算法的控制结构与循环", edition: "《义务教育信息科技课程标准（2022年版）》" },
      HK: { grade: 9, code: "HK-EDB-S3-CL-Alg", chapter: "S3 Computer Literacy: Iteration & Algorithm Tracing", edition: "EDB 初中電腦認知" },
      TW: { grade: 8, code: "108-Info:資P-IV-2", chapter: "國中資訊科技 結構化程式設計（選擇與重複迴圈）", edition: "108課綱 科技領域" },
      SG: { grade: 9, code: "SG-O-Comp-2.2", chapter: "O-Level Computing: Selection & Iteration", edition: "MOE Computing" },
      MY: { grade: 8, code: "MY-KSSM-ASK-T2-3.2", chapter: "Form 2 Asas Sains Komputer: Struktur Kawalan Ulangan", edition: "DSKP ASK" },
      JP: { grade: 10, code: "JP-MEXT-Info1-3A", chapter: "高校情報I アルゴリズムと反復構造", edition: "高校学習指導要領" },
      KR: { grade: 8, code: "KR-2022:[9정03-06]", chapter: "중학교 정보 제어 구조(선택·반복)와 변수 추적", edition: "2022 개정 정보과" },
      UK: { grade: 8, code: "UK-NC-KS3-CS-Prog", chapter: "KS3 Programming: Iteration & Trace Tables", edition: "England NC KS3" },
      US: { grade: 9, code: "CSTA.3A-AP-15", chapter: "Iteration & Program State Tracing", edition: "CSTA / AP CSP" },
    },
  },
  {
    id: "mt_cs_arrays_binary_search",
    subjectId: "computing",
    domain: "Searching & Divide-and-Conquer",
    domainI18n: { "zh-CN": "二分查找与分治思想", "zh-TW": "二分搜尋法", en: "Binary Search & Halving Bounds", ja: "二分探索法", ko: "이진 탐색 알고리즘", ms: "Carian Perduaan" },
    cognitiveType: "reasoning",
    baselineGrade: 9,
    centrality: 0.83,
    title: {
      "zh-CN": "有序序列二分查找原理与最坏比较次数 ⌊log₂N⌋ + 1",
      "zh-TW": "有序陣列二分搜尋與最多比較次數",
      en: "Binary Search Preconditions & Worst-Case Comparisons",
      ja: "整列済み配列の二分探索と最大比較回数",
      ko: "정렬된 배열의 이진 탐색과 최대 비교 횟수",
      ms: "Carian Perduaan & Bilangan Perbandingan Maksimum",
    },
    description: {
      "zh-CN": "理解二分查找必须以“数据已按单调顺序排列”为前提，每次比较排除一半候选区间，计算最坏情况比较次数。",
      en: "Apply binary search on sorted arrays and compute worst-case comparison count ⌊log₂ N⌋ + 1.",
    },
    masteryCriteria: [
      { "zh-CN": "精准计算长度为 2^k - 1（如 7、15、31、63、127）的有序表二分查找最多比较 k 次", en: "Compute exact worst-case comparisons k for N = 2^k - 1 sorted elements" },
    ],
    homeCheckPrompt: {
      "zh-CN": "问孩子：心里想一个 1 到 100 之间的整数，每次只回答“大了/小了/猜中了”，为什么最多 7 次保证能猜中？",
      en: "Ask: In a 'Guess My Number' game from 1 to 100 with Higher/Lower hints, why are 7 guesses ALWAYS enough?",
    },
    microLesson: {
      intuition: {
        "zh-CN": "每问一次正中间那个数，候选范围直接砍半！2⁷ = 128 > 100，所以哪怕 100 个数最多砍 7 刀必见分晓。",
        en: "Each midpoint check halves the search space; since 2⁷ = 128 ≥ 100, at most 7 comparisons find any element.",
      },
      coreFormula: "$C_{\\max}(N) = \\lfloor \\log_2 N \\rfloor + 1 \\quad (N \\ge 1, \\text{ sorted})$",
      steps: [
        {
          title: { "zh-CN": "对数折半计数法", en: "Halving Count via Powers of 2" },
          body: { "zh-CN": "N = 15 时：15 → 7 → 3 → 1 → 0，共需最多 4 次比较（因 2³ ≤ 15 < 2⁴）。", en: "For N = 15 sorted items, 2³ ≤ 15 < 2⁴, so worst-case comparisons = 3 + 1 = 4." },
          checkQuestion: { "zh-CN": "在含 31 个升序元素的数组中执行二分查找，最坏情况下最多需要比较几次？", en: "In a sorted array of 31 elements, what is the maximum number of binary search comparisons?" },
          checkAnswer: "5",
        },
      ],
      misconceptions: [
        {
          tag: "misc_cs_bsearch_half_linear",
          label: { "zh-CN": "把二分查找最坏比较次数误算成 N/2（混淆折半对数与线性减半）", en: "Computing worst-case binary search comparisons as N/2 instead of ⌊log₂ N⌋ + 1" },
          wrongPattern: { "zh-CN": "31 个元素二分查找最多比较次数错算成 15 或 16 次", en: "Saying 31 elements require 15 comparisons instead of 5" },
          remediationTip: { "zh-CN": "不是只折半一次，而是“每一轮都继续折半”！看 2 的几次方能盖住 N。", en: "Binary search halves REPEATEDLY every step: count powers of 2, not N ÷ 2!" },
        },
      ],
    },
    generatorKey: "cs_binary_search",
    regionalCodeOverrides: {
      CN: { grade: 10, code: "cit-2017:B1-Alg-3", chapter: "《普通高中信息技术》必修1 数据与计算（二分查找算法效率）", edition: "人教/浙教版《普通高中信息技术》（2017课标2020修订）" },
      HK: { grade: 10, code: "HKDSE-ICT-D2", chapter: "HKDSE ICT: Linear vs Binary Search", edition: "HKDSE ICT" },
      TW: { grade: 9, code: "108-Info:資A-IV-3", chapter: "國中九年級 陣列與基本搜尋演算法（二分搜尋）", edition: "108課綱 科技領域" },
      SG: { grade: 10, code: "SG-O-Comp-2.4", chapter: "Search Algorithms: Binary Search", edition: "MOE Computing" },
      MY: { grade: 9, code: "MY-KSSM-ASK-T3-3.1", chapter: "Carian Linear & Carian Perduaan", edition: "DSKP ASK" },
      JP: { grade: 10, code: "JP-MEXT-Info1-3B", chapter: "高校情報I 線形探索と二分探索の比較回数", edition: "学習指導要領" },
      KR: { grade: 10, code: "KR-2022:[12정03-03]", chapter: "고등학교 정보 순차 탐색과 이진 탐색", edition: "2022 개정 정보" },
      UK: { grade: 10, code: "UK-GCSE-CS-2.1.2", chapter: "GCSE Standard Searching Algorithms: Binary Search", edition: "GCSE Computer Science" },
      US: { grade: 10, code: "AP-CSA-CON-2.P", chapter: "Binary Search & Logarithmic Halving", edition: "AP CSP / CSA" },
    },
  },
  {
    id: "mt_cs_algo_complexity",
    subjectId: "computing",
    domain: "Computational Complexity",
    domainI18n: { "zh-CN": "算法时间复杂度分析", "zh-TW": "時間複雜度 Big-O", en: "Time Complexity & Nested Loops", ja: "計算量とオーダー記法", ko: "알고리즘 시간 복잡도", ms: "Kerumitan Masa Algoritma" },
    cognitiveType: "modeling",
    baselineGrade: 11,
    centrality: 0.78,
    title: {
      "zh-CN": "嵌套循环基本操作次数与二次渐进时间复杂度 Θ(n²) / O(n²)",
      "zh-TW": "巢狀迴圈執行次數與二次時間複雜度 Θ(n²) / O(n²)",
      en: "Nested Loop Operation Counts & Quadratic Scaling Θ(n²) / O(n²)",
      ja: "二重ループの実行回数と計算量 Θ(n²)・O(n²)",
      ko: "중첩 반복문 수행 횟수와 시간 복잡도 Θ(n²)·O(n²)",
      ms: "Gelung Bersarang & Kerumitan Masa Θ(n²) / O(n²)",
    },
    description: {
      "zh-CN": "统计双重循环内层语句执行总次数，理解紧确二次复杂度 Θ(n²)（及 O(n²) 上界主项为 n² 的算法）在数据规模扩大 k 倍时耗时约扩大 k² 倍。",
      en: "Count inner-loop executions in nested loops and predict k² runtime scaling for tight quadratic Θ(n²) algorithms when input size scales by k.",
    },
    masteryCriteria: [
      { "zh-CN": "区分上界 O(n²) 与紧确界 Θ(n²)，准确推算 Θ(n²) 二次增长算法在输入规模翻 k 倍后的运行时间倍率 k²", en: "Distinguish upper bound O(n²) from tight bound Θ(n²) and predict T(k·n) ≈ k² · T(n) for quadratic Θ(n²) algorithms" },
    ],
    homeCheckPrompt: {
      "zh-CN": "问孩子：班里每个人都要和其他所有人握一次手，人数从 20 人翻倍到 40 人，握手总次数是翻 2 倍，还是翻大约 4 倍？",
      en: "Ask: If everyone in a room shakes hands with everyone else, when room size doubles from 20 to 40, do handshakes double or roughly quadruple?",
    },
    microLesson: {
      intuition: {
        "zh-CN": "外层跑 n 圈、每圈里面又跑 n 步，总步数是面积 n×n = n²（紧确阶 Θ(n²)）！边长翻 3 倍，正方形面积翻 3² = 9 倍。（注：严格预测耗时比例需紧确界 Θ(n²)，因 O(n²) 仅表示渐进上界。）",
        en: "An n × n nested loop behaves like the area of a square (tight bound Θ(n²)): scaling side n by k scales work by k²! (Note: O(n²) is an upper bound, while Θ(n²) guarantees quadratic scaling.)",
      },
      coreFormula: "$T(k \\cdot n) \\approx k^2 \\cdot T(n) \\quad \\text{for } T(n) \\in \\Theta(n^2) \\; (n \\gg 1)$",
      steps: [
        {
          title: { "zh-CN": "二次紧确阶 Θ(n²) 倍率速算", en: "Quadratic Θ(n²) Scaling Factor" },
          body: { "zh-CN": "紧确复杂度为 Θ(n²) 的选择/冒泡排序处理 1000 条数据耗时 2 秒；当数据量扩大 3 倍至 3000 条时，耗时约 2 × 3² = 18 秒。", en: "If a Θ(n²) sort takes 2 s for N = 1000, then for N = 3000 (3×) it takes ≈ 2 × 3² = 18 s." },
          checkQuestion: { "zh-CN": "某紧确复杂度为 Θ(n²) 的算法处理 N=500 耗时 3 秒，处理 N=1000（扩大2倍）约耗时多少秒？", en: "A Θ(n²) quadratic algorithm takes 3 s for N=500. Estimate runtime (s) for N=1000:" },
          checkAnswer: "12",
          checkUnit: "s",
          checkAcceptedEquivalents: ["12 s", "12s", "12秒", "12초", "12 saat"],
        },
      ],
      misconceptions: [
        {
          tag: "misc_cs_quad_linear_scale",
          label: { "zh-CN": "将 Θ(n²) 二次复杂度当成线性比例算耗时（漏掉倍率平方），或混淆上界 O 与紧确界 Θ", en: "Scaling Θ(n²) runtime linearly by k instead of quadratically by k², or confusing upper bound O with tight bound Θ" },
          wrongPattern: { "zh-CN": "规模扩大 3 倍，Θ(n²) 原耗时 2 秒错算成 2 × 3 = 6 秒", en: "Predicting 2 × 3 = 6 s instead of 2 × 9 = 18 s" },
          remediationTip: { "zh-CN": "紧确二次阶 Θ(n²) 看指数 2：输入乘 k，时间约乘 k²！", en: "For tight quadratic growth Θ(n²), multiplying input size by k multiplies operations by k²." },
        },
      ],
    },
    generatorKey: "cs_complexity_scale",
    regionalCodeOverrides: {
      CN: { grade: 11, code: "cit-2017:XB1-Alg-4", chapter: "《普通高中信息技术》选择性必修1 数据与数据结构（算法效率度量）", edition: "人教/浙教版《普通高中信息技术》（2017课标2020修订）" },
      HK: { grade: 11, code: "HKDSE-ICT-Elective-A", chapter: "S5 ICT Software Dev: Algorithm Efficiency", edition: "HKDSE ICT" },
      TW: { grade: 10, code: "108-Info:資A-V-3", chapter: "高中資訊科技 演算法效能分析與複雜度", edition: "108課綱 科技領域" },
      SG: { grade: 11, code: "SG-A-Comp-H2-2.3", chapter: "H2 Computing: Complexity O(n) vs O(n²)", edition: "GCE A-Level Computing" },
      MY: { grade: 11, code: "MY-KSSM-SK-T5-1.4", chapter: "Form 5 Sains Komputer: Kecekapan Algoritma", edition: "DSKP Sains Komputer" },
      JP: { grade: 11, code: "JP-MEXT-Info2-2A", chapter: "高校情報II アルゴリズムの計算量比較", edition: "高校学習指導要領" },
      KR: { grade: 11, code: "KR-2022:[12정03-02]", chapter: "알고리즘 수행 시간과 효율성 분석", edition: "2022 개정 정보" },
      UK: { grade: 12, code: "UK-ALevel-CS-Y12-4.4", chapter: "A-Level Computer Science Year 12: Big-O Time Complexity", edition: "AQA / OCR A-Level CS" },
      US: { grade: 11, code: "AP-CSP-AAP-4.A", chapter: "Reasonable vs Quadratic/Exponential Runtime", edition: "AP CSP / CSA" },
    },
  },
];
