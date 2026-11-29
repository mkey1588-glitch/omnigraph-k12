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

export const COMMON_COPY = {
  educatorOrParentRequired: c(
    "当前处于学生视图，访问教研组卷或护航打印需切换至教师或家长身份。",
    "You are currently in Student view. Switch to a Teacher or Parent persona to access educator/guardian tools.",
    "現在は生徒ビューです。作問・保護者印刷を利用するには教員または保護者ロールに切り替えてください。",
    "현재 학생 뷰입니다. 출제·학부모 인쇄 도구를 사용하려면 교사 또는 학부모 역할로 전환해 주세요.",
    "Anda kini dalam paparan Pelajar. Tukar kepada peranan Guru atau Ibu Bapa untuk mengakses alat pendidik/penjaga."
  ),
  switchToTeacherDemoBtn: c(
    "切换为演示教师",
    "Switch to Demo Teacher",
    "デモ教員に切替",
    "데모 교사로 전환",
    "Tukar ke Guru Demo"
  ),
  switchToParentDemoBtn: c(
    "切换为演示家长",
    "Switch to Demo Parent",
    "デモ保護者に切替",
    "데모 학부모로 전환",
    "Tukar ke Ibu Bapa Demo"
  ),
  requestFailedPrefix: c(
    "操作未生效：",
    "Action failed: ",
    "操作に失敗しました：",
    "작업이 적용되지 않았습니다: ",
    "Tindakan gagal: "
  ),
  savedSuccessBanner: c(
    "设置已成功保存并同步。",
    "Settings saved and synced.",
    "設定を保存し同期しました。",
    "설정이 저장되어 동기화되었습니다.",
    "Tetapan telah disimpan dan disegerakkan."
  ),
};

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
 * Mainland Simplified Chinese code points absent from Japanese Jōyō/Jinmeiyō & JIS X 0208
 * (plus `个` U+4E2A, a rare JIS Level-2 glyph intentionally included because modern Japanese writes `個` / `ヶ`),
 * while excluding Japanese Shinjitai Kanji such as 学, 数, 実, 体, 図, 関, 国, 会, 発, 変, 対, 点, 線, 覚, 観, 験, 館, 鉄, 駅, 随, 触, and math 棱 (U+68F1).
 */
const SIMPLIFIED_CHINESE_NON_JAPANESE_RE =
  /[个专业丛东丝丢严丧临为丽举义乌乐乔习乡书买亏亚产亩亲亵亸亿仅仑仓仪们优伛伞伟传伣伤伥伦伧伪伫佥侣侥侦侧侨侩侪侬俨俩俪俫俭债倾偻偾偿傥傧储傩兑兖兰兴兹兽冁冈军农冯冻净凤凫凯击凿刍则刚创删别刬刭刽刿剀剂剐剑剧劝办务劢动劲劳势勋勚匦匮华协单卖卢卤卫厅历厉压厌厍厐厕厢厣县叁叆叇发变叹叽吕吗吣呐呒呓呖呗员呙呛呜咙咛咝哑哒哓哔哕哗哙哜哝哟唛唝唠唡唢唤啧啬啭啮啰啴啸喷喽喾嗫嗳嘤噜嚣团围囵图圆圹场块坚坛坜坝坞坟坠垄垅垆垒垦垫垭垯垱垲垴埘埙埚埯堑塆墙壶壸处备够头夹夺奁奂奋奖妆妇妈妩妪妫姗姹娅娆娇娈娱娲娴婳婴婵婶媪媭嫒嫔嫱嬷孙孪实宠审宪宫宽宾对寻导尔尘尝尧尴层屃屉屦屿岁岂岖岗岘岙岚岛岽岿峃峄峣峤峥峦崂崃崄崭嵘嵚嵝巅巯币帅师帏帐帜带帧帱帻帼幂庆庐庑库应庙庞废庼廪张弪弹强归录彟彻徕忆忏忧忾怀态怂怃怄怅怆总怼怿恳恶恸恹恺恻恼恽悫悬悭悮悯惩惫惬惭惯愤愦慑慭懑懒懔戆戋戏戗战戬户执扩扪扫扬扰抚抟抠抡抢护报拟拢拣拥拦拧拨择挚挛挜挝挞挠挡挢挣挤挥挦捝捞损捡换捣掳掷掸掺掼揽揾揿搀搁搂搅摄摅摆摇摈摊撄撵撷撸撺擞攒敌敛敩斋斓斩时旷旸昙昽显晓晔晕晖暂暧术杀杂权杨杩枞枣枥枧枨枪枫枭柠柽栀栅标栈栉栊栋栌栎栏树样桠桡桢桤桥桦桨桩梾梿检棁棂椟椠椤椭榄榅榇榈榉槚槛槟槠樯樱橥橹橼檩欢歼殇殒殓殚殡毁毂毕毙毵氇氢氩氲汇汉汤沣沤沥沦沧沨沩泞泶泷泸泺泼泽泾洁浃浆浇浈浉浊测浍济浏浐浑浒浓浔浕涝涞涟涠涡涢涣涤润涧涨涩渌渍渎渐渑渔渖溁溃溅溆溇滗滚滟滠满滢滤滥滦滨滩滪漤潆潇潋潍澛澜濑濒灏灭灿炀炜炝炼炽烁烂烃烛烦烧烨烩烫热焕焖焘煴爱爷牍牦牵牺犊犷犸狈狝狞狮狯狰狱狲猃猎猕猡獭玑玙玚玛玮环现玱玺珐珑珰珲琎琏琐琼瑷璎瓒电畅疖疗疟疠疡疬疭疮疯痈痉痖痨痪痫瘅瘆瘗瘪瘫瘾瘿癞癣癫皑皱皲盏盐监盘眍眬睁睐睑瞆瞒矫矶矾矿砀码砖砗砚砜砻砾础硁硕硖硗硙硚硷碛碜祃祎祯祸秃秆积秽秾稆稣稳穑穷窍窎窜窝窥窦窭竖竞笃笕笺笼笾筚筛筜筼签简箓箦箧箨箩箫篑篓篮篯篱簖籁籴类粜粝粪糁紧絷纟纠纡红纣纤纥约级纨纩纪纫纬纭纮纯纰纱纲纳纴纵纶纷纸纹纺纻纼纽纾线绀绁绂练组绅细织终绉绊绋绌绍绎经绐绑绒结绔绕绖绗绘给绚绛络绝绞统绠绡绢绣绤绥绦继绨绩绪绫绬续绮绯绰绱绲绳维绵绶绷绸绹绺绻综绽绾绿缀缁缂缃缄缅缆缇缈缉缊缋缌缍缎缏缐缑缒缓缔缕编缗缘缙缚缛缜缝缞缟缠缡缢缣缤缥缦缧缨缩缪缫缬缭缮缯缰缱缲缳缴缵罂罗罚罢罴羁羟翘翙翚耢耧耸聂聋职聍联聩聪肃肠肮肾肿胀胁胜胧胨胪胫脏脐脑脓脔脶脸腘腻腽腾膑臜舆舣舰舱舻艰艳艺节芈芗芜苁苇苈苋苌苍苎苏茏茑茔茕茧荆荙荚荛荜荞荟荠荡荤荥荦荧荨荩荪荫荬荭荮药莲莳莴莶获莸莹莺莼萚萝萤营萦萧萨蒇蒉蒌蓝蓟蓠蓣蓥蓦蔷蔹蔺蔼蕰蕲蕴藓虏虑虮虽虾虿蚀蚁蚂蚬蛊蛏蛰蛱蛲蛳蛴蜕蜗蝇蝈蝾螀螨蟏衔补衬衮袄袅袆袭袯裆裈裢裣裤裥褛褴襕见观觃规觅视觇览觉觊觋觌觍觎觏觐觑觞觯訚詟誊讠计订讣认讥讦讧讨让讪讫讬训议讯记讱讲讳讴讵讶讷许讹论讻讼讽设访诀证诂诃评诅识诇诈诉诊诋诌词诎诏诐译诒诓诔试诖诗诘诙诚诛诜话诞诟诠诡询诣诤该详诧诨诩诪诫诬语诮误诰诱诲诳说诵诶请诸诹诺读诼诽课诿谀谁谂调谄谅谆谇谈谊谋谌谍谎谏谐谑谒谓谔谕谖谗谘谙谚谛谜谝谞谟谠谡谢谣谤谥谦谧谨谩谪谫谬谭谮谯谰谱谲谳谴谵谶豮贝贞负贠贡财责贤败账货质贩贪贫贬购贮贯贰贱贲贳贴贵贶贷贸费贺贻贼贽贾贿赀赁赂赃资赅赆赇赈赉赊赋赌赍赎赏赐赑赒赓赔赕赖赗赘赙赚赛赜赝赞赟赠赡赢赣赪赵趋趱趸跃跄跞跶跷跸跹跻踬踯蹑蹒蹿躏躜车轧轨轩轪轫转轭轮软轰轱轲轳轴轵轶轷轸轹轺轻轼载轾轿辀辁辂较辄辅辆辇辈辉辊辋辌辍辎辏辐辑辒输辔辕辖辗辘辙辚辩辫边辽过迈还这进远违连迟迳选逊递逦逻遗邓邝邬邮邹邺邻郏郐郑郓郦郧郸酂酝酦酱酽酾酿释鉴銮錾钅钆钇针钉钊钋钌钍钎钏钐钑钒钓钔钕钖钗钘钙钚钛钜钝钞钟钠钡钢钣钤钥钦钧钨钩钪钫钬钭钮钯钰钱钲钳钴钵钶钷钸钹钺钻钼钽钾钿铀铁铂铃铄铅铆铇铈铉铊铋铌铍铎铏铐铑铒铓铔铕铖铗铘铙铚铛铜铝铞铟铠铡铢铣铤铥铦铧铨铩铪铫铬铭铮铯铰铱铲铳铴铵银铷铸铹铺铻铼铽链铿销锁锂锃锄锅锆锇锈锉锊锋锌锍锎锏锐锑锒锓锔锕锖锗锘错锚锛锜锝锞锟锠锡锢锣锤锥锦锧锨锩锪锫锬锭键锯锰锱锲锳锴锵锶锷锸锹锺锻锼锽锾锿镀镁镂镃镄镅镆镇镈镉镊镋镌镍镎镏镐镑镒镓镔镕镖镗镘镙镚镛镜镝镞镟镠镡镢镣镤镥镦镧镨镩镪镫镬镭镮镯镰镱镲镳镴镵镶长门闩闪闫闬闭问闯闰闱闲闳间闵闶闷闸闹闺闻闼闽闾闿阀阁阂阃阄阅阆阇阈阉阊阋阌阍阎阏阐阑阒阓阔阕阖阗阘阙阚阛队阵阶际陆陇陈陉陕陧陨险隐难雏雠雳雾霁霭靓靥鞑鞒鞯韦韧韨韩韪韫韬页顶顷顸项顺须顼顽顾顿颀颁颂颃预颅领颇颈颉颊颋颌颍颎颏颐频颒颓颔颕颖颗题颙颚颛颜额颞颟颠颡颢颤颥颦颧风飏飐飑飒飓飔飕飖飗飘飙飚飞飨餍饣饤饥饦饧饨饩饪饫饬饭饮饯饰饱饲饳饴饵饶饷饸饹饺饻饼饽饾饿馀馁馂馃馄馅馆馇馈馉馊馋馌馍馎馏馐馑馒馓馔馕马驭驮驯驰驱驲驳驴驵驶驷驸驹驺驻驼驽驾驿骀骁骂骃骄骅骆骇骈骉骊骋验骍骎骏骐骑骒骓骔骕骖骗骘骙骚骛骜骝骞骟骠骡骢骣骤骥骦骧髅髋髌鬓鬶魇魉鱼鱽鱾鱿鲀鲁鲂鲃鲄鲅鲆鲇鲈鲉鲊鲋鲌鲍鲎鲏鲐鲑鲒鲓鲔鲕鲖鲗鲘鲙鲚鲛鲜鲝鲞鲟鲠鲡鲢鲣鲤鲥鲦鲧鲨鲩鲪鲫鲬鲭鲮鲯鲰鲱鲲鲳鲴鲵鲶鲷鲸鲹鲺鲻鲼鲽鲾鲿鳀鳁鳂鳃鳄鳅鳆鳇鳈鳉鳊鳋鳌鳍鳎鳏鳐鳑鳒鳓鳔鳕鳖鳗鳘鳙鳚鳛鳜鳝鳞鳟鳠鳡鳢鳣鳤鸟鸠鸡鸢鸣鸤鸥鸦鸧鸨鸩鸪鸫鸬鸭鸮鸯鸰鸱鸲鸳鸴鸵鸶鸷鸸鸹鸺鸻鸼鸽鸾鸿鹀鹁鹂鹃鹄鹅鹆鹇鹈鹉鹊鹋鹌鹍鹎鹏鹐鹑鹒鹓鹔鹕鹖鹗鹘鹙鹚鹛鹜鹝鹞鹟鹠鹡鹢鹣鹤鹥鹦鹧鹨鹩鹪鹫鹬鹭鹮鹯鹰鹱鹲鹳鹴鹾黉黡黩黪黾鼋鼍齐齑齿龀龁龂龃龄龅龆龇龈龉龊龋龌龙龚龛龟鿎鿏鿔鿭刘吴园运适帮离种阳阴开两丰么众关养减启圣壳复异惊极构灵确笔荣达迁]/u;

/**
 * Chinese-only function words / school terms written in Kanji shared with Traditional/Japanese
 * so they are reliably flagged as foreign in Japanese (`ja`) locale even without Simplified-only code points.
 */
const CHINESE_ONLY_PHRASE_FOR_JA_RE =
  /不知道|无法|無法|因为|因為|所以|没有|沒有|这里|這裡|我们|我們|这个|這個|什么|什麼|怎么|怎麼|为什么|為什麼|哪裡|哪里|待訂正|待订正|未作答|老師|年級|班級|錯題|清零/;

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
      SIMPLIFIED_CHINESE_NON_JAPANESE_RE.test(str) ||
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

const NAMED_HTML_ENTITIES: Record<string, string> = {
  lt: "<",
  gt: ">",
  amp: "&",
  quot: '"',
  apos: "'",
  colon: ":",
  tab: "\t",
  newline: "\n",
};

/**
 * Safe single-pass HTML/XML entity decoder:
 * - Decodes decimal `&#(\d+);` and hex `&#[xX]([0-9a-fA-F]+);` ONLY when code point is a valid printable scalar
 *   (`0x20 <= cp <= 0x10ffff`, excluding surrogates `0xd800..0xdfff` and C1 controls `0x7f..0x9f`),
 *   replacing invalid/out-of-range code points (e.g. `&#9999999;`, `&#x110000;`, `&#0;`) with `\uFFFD` (zero `RangeError` DoS!).
 * - Decodes common named entities (`&lt;`, `&gt;`, `&amp;`, `&quot;`, `&apos;`, `&colon;`, `&tab;`, `&newline;`).
 */
export function decodeHtmlEntitiesSafe(str: string): string {
  if (!str || !str.includes("&")) return str;
  return str.replace(
    /&#[xX]([0-9a-fA-F]+);?|&#(\d+);?|&(colon|apos|tab|newline);|&(lt|gt|amp|quot);?/gi,
    (_match, hex?: string, dec?: string, namedStrict?: string, namedLegacy?: string) => {
      if (hex !== undefined) {
        const trimmed = hex.replace(/^0+/, "") || "0";
        if (trimmed.length > 6) return "\uFFFD";
        const cp = parseInt(trimmed, 16);
        if (
          Number.isFinite(cp) &&
          cp >= 0x20 &&
          cp <= 0x10ffff &&
          !(cp >= 0xd800 && cp <= 0xdfff) &&
          !(cp >= 0x7f && cp <= 0x9f)
        ) {
          return String.fromCodePoint(cp);
        }
        return "\uFFFD";
      }
      if (dec !== undefined) {
        const trimmed = dec.replace(/^0+/, "") || "0";
        if (trimmed.length > 7) return "\uFFFD";
        const cp = parseInt(trimmed, 10);
        if (
          Number.isFinite(cp) &&
          cp >= 0x20 &&
          cp <= 0x10ffff &&
          !(cp >= 0xd800 && cp <= 0xdfff) &&
          !(cp >= 0x7f && cp <= 0x9f)
        ) {
          return String.fromCodePoint(cp);
        }
        return "\uFFFD";
      }
      const key = (namedStrict ?? namedLegacy ?? "").toLowerCase();
      return NAMED_HTML_ENTITIES[key] ?? "\uFFFD";
    }
  );
}

const CANONICAL_SVG_TAGS: Record<string, string> = {
  svg: "svg",
  g: "g",
  path: "path",
  rect: "rect",
  circle: "circle",
  ellipse: "ellipse",
  line: "line",
  polyline: "polyline",
  polygon: "polygon",
  text: "text",
  tspan: "tspan",
  defs: "defs",
  marker: "marker",
  clippath: "clipPath",
};

export const ALLOWED_SVG_TAGS = new Set<string>(Object.values(CANONICAL_SVG_TAGS));

const CANONICAL_SVG_ATTRS: Record<string, string> = {
  viewbox: "viewBox",
  xmlns: "xmlns",
  width: "width",
  height: "height",
  x: "x",
  y: "y",
  x1: "x1",
  y1: "y1",
  x2: "x2",
  y2: "y2",
  dx: "dx",
  dy: "dy",
  cx: "cx",
  cy: "cy",
  r: "r",
  rx: "rx",
  ry: "ry",
  d: "d",
  points: "points",
  fill: "fill",
  "fill-opacity": "fill-opacity",
  stroke: "stroke",
  "stroke-width": "stroke-width",
  "stroke-dasharray": "stroke-dasharray",
  "stroke-linecap": "stroke-linecap",
  "stroke-linejoin": "stroke-linejoin",
  "stroke-opacity": "stroke-opacity",
  opacity: "opacity",
  transform: "transform",
  "text-anchor": "text-anchor",
  "dominant-baseline": "dominant-baseline",
  "alignment-baseline": "alignment-baseline",
  "font-size": "font-size",
  "font-weight": "font-weight",
  "font-family": "font-family",
  "font-style": "font-style",
  "letter-spacing": "letter-spacing",
  class: "class",
  id: "id",
  "marker-end": "marker-end",
  "marker-start": "marker-start",
  "marker-mid": "marker-mid",
  markerwidth: "markerWidth",
  markerheight: "markerHeight",
  markerunits: "markerUnits",
  refx: "refX",
  refy: "refY",
  orient: "orient",
  "clip-path": "clip-path",
  role: "role",
  "aria-label": "aria-label",
  "aria-hidden": "aria-hidden",
  focusable: "focusable",
};

export const ALLOWED_SVG_ATTRS = new Set<string>(Object.values(CANONICAL_SVG_ATTRS));

const URL_FRAGMENT_SVG_ATTRS = new Set([
  "fill",
  "stroke",
  "marker-start",
  "marker-mid",
  "marker-end",
  "clip-path",
]);

const INTERNAL_FRAGMENT_URL_RE = /^url\(\s*#[A-Za-z0-9_-]+\s*\)$/i;

const DISALLOWED_SUBTREE_CONTAINER_TAGS = new Set([
  "foreignobject",
  "iframe",
  "object",
  "applet",
  "audio",
  "video",
  "canvas",
  "form",
  "button",
  "select",
  "textarea",
  "option",
  "noscript",
  "noembed",
  "noframes",
  "xmp",
  "template",
  "desc",
  "title",
  "div",
  "span",
  "p",
  "a",
  "table",
  "ul",
  "ol",
  "li",
  "section",
  "article",
  "header",
  "footer",
  "main",
  "nav",
  "aside",
  "details",
  "dialog",
]);

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeSvgText(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isAsciiWs(ch: string): boolean {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";
}

function isAsciiAlpha(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isTagNameChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) ||
    ch === "-" ||
    ch === "_" ||
    ch === ":"
  );
}

function sanitizeSvgAttributeValue(
  canonicalName: string,
  rawVal: string
): string | null {
  const decoded = decodeHtmlEntitiesSafe(rawVal);
  const compact = decoded
    .replace(/[\u0000-\u0020\u007f-\u009f\uFFFD]+/g, "")
    .toLowerCase();

  if (
    compact.includes("javascript:") ||
    compact.includes("vbscript:") ||
    compact.includes("data:") ||
    compact.includes("@import") ||
    compact.includes("expression(") ||
    compact.includes("-moz-binding") ||
    compact.includes("behavior:") ||
    /\bon[a-z0-9_-]+\s*=/i.test(decoded) ||
    /on[a-z0-9_-]+=/i.test(compact)
  ) {
    return null;
  }

  if (compact.includes("url(")) {
    if (
      !URL_FRAGMENT_SVG_ATTRS.has(canonicalName) ||
      !INTERNAL_FRAGMENT_URL_RE.test(decoded.trim())
    ) {
      return null;
    }
  }

  if (canonicalName === "xmlns" && decoded.trim() !== "http://www.w3.org/2000/svg") {
    return null;
  }

  return escapeHtmlAttr(decoded);
}

function skipRawTextElementContent(src: string, startIdx: number, lowerTag: string): number {
  const len = src.length;
  let k = startIdx;
  while (k < len) {
    const lt = src.indexOf("<", k);
    if (lt === -1) return len;
    if (
      src[lt + 1] === "/" &&
      src.slice(lt + 2, lt + 2 + lowerTag.length).toLowerCase() === lowerTag
    ) {
      const afterName = src[lt + 2 + lowerTag.length] ?? "";
      if (afterName === ">" || afterName === "/" || isAsciiWs(afterName)) {
        const gt = src.indexOf(">", lt + 2 + lowerTag.length);
        return gt === -1 ? len : gt + 1;
      }
    }
    k = lt + 1;
  }
  return len;
}

/**
 * Strict character-by-character HTML/XML lexical state-machine tokenizer + allowlist SVG re-serializer.
 * Guarantees zero mXSS, zero `style` / `on*` / `href` / namespace-confusion breakouts, and zero `RangeError` DoS.
 */
export function sanitizeSvgDiagram(svg?: string): string {
  if (!svg || typeof svg !== "string") return "";

  const len = svg.length;
  const out: string[] = [];
  const openStack: string[] = [];
  const droppedSubtreeStack: string[] = [];
  let nestedSvgDepth = 0;
  let rootOpened = false;
  let i = 0;

  while (i < len) {
    if (svg[i] === "<") {
      // 1. HTML comment <!-- ... -->
      if (svg.startsWith("<!--", i)) {
        const end = svg.indexOf("-->", i + 4);
        i = end === -1 ? len : end + 3;
        continue;
      }

      // 2. CDATA <![CDATA[ ... ]]>
      if (svg.slice(i, i + 9).toUpperCase() === "<![CDATA[") {
        const end = svg.indexOf("]]>", i + 9);
        i = end === -1 ? len : end + 3;
        continue;
      }

      // 3. Declarations / processing instructions <! ... > or <? ... >
      const nextCh = svg[i + 1] ?? "";
      if (nextCh === "!" || nextCh === "?") {
        const end = svg.indexOf(">", i + 2);
        i = end === -1 ? len : end + 1;
        continue;
      }

      // 4. Closing tag </tagName ...>
      if (nextCh === "/") {
        let j = i + 2;
        while (j < len && isAsciiWs(svg[j]!)) j++;
        const nameStart = j;
        while (j < len && isTagNameChar(svg[j]!)) j++;
        const lowerTag = svg.slice(nameStart, j).toLowerCase();
        const gt = svg.indexOf(">", j);
        if (gt === -1) break;
        i = gt + 1;

        if (!rootOpened || !lowerTag) continue;

        const dropIdx = droppedSubtreeStack.lastIndexOf(lowerTag);
        if (dropIdx !== -1) {
          droppedSubtreeStack.length = dropIdx;
          continue;
        }

        if (lowerTag === "svg" && nestedSvgDepth > 0) {
          nestedSvgDepth--;
          continue;
        }

        const canonicalTag = CANONICAL_SVG_TAGS[lowerTag];
        if (!canonicalTag) continue;

        const stackIdx = openStack.lastIndexOf(canonicalTag);
        if (stackIdx !== -1) {
          droppedSubtreeStack.length = 0;
          while (openStack.length > stackIdx) {
            const popped = openStack.pop()!;
            out.push(`</${popped}>`);
          }
          if (openStack.length === 0) {
            break;
          }
        }
        continue;
      }

      // 5. Opening tag <tagName ...>
      if (isAsciiAlpha(nextCh)) {
        let j = i + 1;
        while (j < len && isTagNameChar(svg[j]!)) j++;
        const lowerTag = svg.slice(i + 1, j).toLowerCase();

        const rawAttrs: Array<[string, string]> = [];
        let selfClosing = false;
        let closedGt = false;

        while (j < len) {
          while (j < len && isAsciiWs(svg[j]!)) j++;
          if (j >= len) break;

          if (svg[j] === ">") {
            closedGt = true;
            j++;
            break;
          }
          if (svg[j] === "/" && svg[j + 1] === ">") {
            selfClosing = true;
            closedGt = true;
            j += 2;
            break;
          }
          if (svg[j] === "/") {
            j++;
            continue;
          }

          // Stray '=' without attribute name: consume and discard value
          if (svg[j] === "=") {
            j++;
            while (j < len && isAsciiWs(svg[j]!)) j++;
            if (j < len && (svg[j] === '"' || svg[j] === "'")) {
              const q = svg[j]!;
              j++;
              const qEnd = svg.indexOf(q, j);
              if (qEnd === -1) {
                j = len;
                break;
              }
              j = qEnd + 1;
            } else {
              while (j < len && !isAsciiWs(svg[j]!) && svg[j] !== ">") j++;
            }
            continue;
          }

          const attrStart = j;
          while (
            j < len &&
            !isAsciiWs(svg[j]!) &&
            svg[j] !== "=" &&
            svg[j] !== ">" &&
            svg[j] !== "/"
          ) {
            j++;
          }
          const attrNameLower = svg.slice(attrStart, j).toLowerCase();
          while (j < len && isAsciiWs(svg[j]!)) j++;

          let attrRawVal = "";
          if (j < len && svg[j] === "=") {
            j++;
            while (j < len && isAsciiWs(svg[j]!)) j++;
            if (j < len && (svg[j] === '"' || svg[j] === "'")) {
              const quote = svg[j]!;
              j++;
              const qEnd = svg.indexOf(quote, j);
              if (qEnd === -1) {
                // Unclosed attribute quote runs to EOF — discard incomplete tag
                j = len;
                closedGt = false;
                break;
              }
              attrRawVal = svg.slice(j, qEnd);
              j = qEnd + 1;
            } else {
              const valStart = j;
              while (j < len && !isAsciiWs(svg[j]!) && svg[j] !== ">") {
                if (svg[j] === "/" && svg[j + 1] === ">") break;
                j++;
              }
              attrRawVal = svg.slice(valStart, j);
            }
          }

          if (attrNameLower) {
            rawAttrs.push([attrNameLower, attrRawVal]);
          }
        }

        i = j;
        // Incomplete tag reaching EOF without closing '>' is discarded
        if (!closedGt) break;

        // Always skip raw-text script/style blocks completely
        if ((lowerTag === "script" || lowerTag === "style") && !selfClosing) {
          i = skipRawTextElementContent(svg, i, lowerTag);
          continue;
        }

        // Ignore everything before the root <svg> opens
        if (!rootOpened) {
          if (lowerTag !== "svg") continue;
          rootOpened = true;
        } else {
          if (droppedSubtreeStack.length > 0) {
            if (!selfClosing && DISALLOWED_SUBTREE_CONTAINER_TAGS.has(lowerTag)) {
              droppedSubtreeStack.push(lowerTag);
            }
            continue;
          }
          // Disallow nested <svg> inside root <svg>
          if (lowerTag === "svg") {
            if (!selfClosing) nestedSvgDepth++;
            continue;
          }
        }

        const canonicalTag = CANONICAL_SVG_TAGS[lowerTag];
        if (!canonicalTag) {
          if (!selfClosing && DISALLOWED_SUBTREE_CONTAINER_TAGS.has(lowerTag)) {
            droppedSubtreeStack.push(lowerTag);
          }
          continue;
        }

        // Validate and canonically re-serialize allowlisted attributes
        const serializedAttrs: string[] = [];
        const seenAttrs = new Set<string>();
        for (const [attrLower, rawVal] of rawAttrs) {
          const canonicalAttr = CANONICAL_SVG_ATTRS[attrLower];
          if (!canonicalAttr || seenAttrs.has(canonicalAttr)) continue;
          const safeEscaped = sanitizeSvgAttributeValue(canonicalAttr, rawVal);
          if (safeEscaped === null) continue;
          seenAttrs.add(canonicalAttr);
          serializedAttrs.push(` ${canonicalAttr}="${safeEscaped}"`);
        }

        const attrChunk = serializedAttrs.join("");
        if (canonicalTag === "svg") {
          out.push(`<svg${attrChunk}>`);
          if (selfClosing) {
            out.push("</svg>");
            break;
          }
          openStack.push("svg");
        } else if (selfClosing) {
          out.push(`<${canonicalTag}${attrChunk}/>`);
        } else {
          out.push(`<${canonicalTag}${attrChunk}>`);
          openStack.push(canonicalTag);
        }
        continue;
      }

      // 6. Bare '<' in text (e.g. "x < 5" inside <text>)
      if (
        rootOpened &&
        droppedSubtreeStack.length === 0 &&
        (openStack.includes("text") || openStack.includes("tspan"))
      ) {
        out.push("&lt;");
      }
      i++;
      continue;
    }

    // Plain text slice up to next '<'
    const nextLt = svg.indexOf("<", i);
    const rawText = nextLt === -1 ? svg.slice(i) : svg.slice(i, nextLt);
    i = nextLt === -1 ? len : nextLt;

    if (!rootOpened || droppedSubtreeStack.length > 0) continue;

    if (openStack.includes("text") || openStack.includes("tspan")) {
      out.push(escapeSvgText(decodeHtmlEntitiesSafe(rawText)));
    } else if (/^[ \t\r\n]+$/.test(rawText)) {
      out.push(rawText);
    }
  }

  if (!rootOpened) return "";

  while (openStack.length > 0) {
    const popped = openStack.pop()!;
    out.push(`</${popped}>`);
  }

  const serialized = out.join("");
  if (!serialized.startsWith("<svg") || !serialized.endsWith("</svg>")) {
    return "";
  }
  return serialized;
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

  // Region-first voltage symbol: Mainland China (`CN`) uses `U`, international regions (`SG/MY/JP/KR/UK/US/HK/TW`) use `V`.
  const useVoltageV =
    regionCode !== undefined ? regionCode !== "CN" : locale !== "zh-CN";
  const voltSym = useVoltageV ? "V" : "U";

  const sourceFullLabel: string = (() => {
    switch (locale) {
      case "zh-CN":
        return `${voltSym}（电源）`;
      case "zh-TW":
        return `${voltSym} (電源)`;
      case "en":
        return `${voltSym} (Source)`;
      case "ja":
        return `${voltSym}（電源）`;
      case "ko":
        return `${voltSym} (전원)`;
      case "ms":
        return `${voltSym} (Sumber)`;
      default:
        return `${voltSym} (Source)`;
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
      .replace(/[UV]\s*\(Source\)/g, sourceFullLabel)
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
    } else {
      txt = txt.replace(/^(\s*)V = (\d+\s*V\b)/g, "$1U = $2");
    }

    if (locale === "zh-TW") {
      txt = toTraditionalChinese(txt);
    }

    return `>${txt}<`;
  });

  return sanitizeSvgDiagram(out);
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
  if (trimmed.includes("::")) {
    const sepIdx = trimmed.indexOf("::");
    const uid = trimmed.slice(0, sepIdx).trim();
    const rawName = trimmed.slice(sepIdx + 2).trim();
    if (uid === "tch_wang") {
      return SEED_USER_I18N.tch_wang.name[locale];
    }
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
  if (
    trimmed === "tch_wang" ||
    trimmed.includes("Evelyn Wang") ||
    trimmed.includes("王知行")
  ) {
    return SEED_USER_I18N.tch_wang.name[locale];
  }
  if (SEED_USER_I18N[trimmed]) {
    return SEED_USER_I18N[trimmed].name[locale];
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

const SEED_PACT_DEFAULT_TITLES: Record<string, ReadonlySet<string>> = {
  pact_leo: new Set([
    "周末香港科学馆电学特展门票 + 自由球场运动 2 小时",
    "週末香港科學館電學特展門票 + 自由球場運動 2 小時",
    ...Object.values(SEED_PACT_REWARD_I18N.pact_leo),
  ]),
  pact_mia: new Set([
    ...Object.values(SEED_PACT_REWARD_I18N.pact_mia),
  ]),
};

export function localizePactReward(
  pact: { id: string; rewardTitle: string },
  locale: LocaleCode
): string {
  const trimmed = (pact.rewardTitle ?? "").trim();
  const seedMap = SEED_PACT_REWARD_I18N[pact.id];
  if (seedMap) {
    const defaultTitles = SEED_PACT_DEFAULT_TITLES[pact.id];
    const isUnmodifiedDefault = defaultTitles
      ? defaultTitles.has(trimmed)
      : Object.values(seedMap).includes(trimmed);
    if (isUnmodifiedDefault) {
      return seedMap[locale];
    }
  }
  if (locale === "zh-CN" && !hasForeignScriptForLocale(trimmed, "zh-CN")) {
    return trimmed;
  }
  if (locale === "zh-TW" && !hasForeignScriptForLocale(trimmed, "zh-TW")) {
    return toTraditionalChinese(trimmed);
  }
  if (!trimmed || hasForeignScriptForLocale(trimmed, locale)) {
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
  return trimmed;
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
