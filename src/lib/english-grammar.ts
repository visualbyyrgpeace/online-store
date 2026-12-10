/** Nội dung mục "Công thức & ghi nhớ" (tách riêng, không liên quan tới thẻ từ NGSL). */

export type Accent = "emerald" | "sky" | "amber" | "violet";

export type GrammarTopic = {
  id: string;
  /** Tên chủ điểm */
  title: string;
  /** Công thức / quy tắc cần thuộc (xuống dòng bằng \n) */
  f: string;
  /** Câu ví dụ tiếng Anh */
  e: string;
  /** Nghĩa tiếng Việt của câu ví dụ */
  v: string;
};

export type GrammarLevel = {
  id: string;
  rank: number;
  rankName: string;
  priority: string;
  code: string;
  name: string;
  when: string;
  goal: string;
  accent: Accent;
  topics: GrammarTopic[];
};

export const GRAMMAR_LEVELS: GrammarLevel[] = [
  {
    id: "a1",
    rank: 1,
    rankName: "Bắt buộc phải thuộc",
    priority: "Ưu tiên cao nhất",
    code: "A1",
    name: "Nền móng",
    when: "Học đầu tiên · Khoảng 7–10 ngày",
    goal: "Có thể tự giới thiệu, đặt câu hỏi, trả lời và diễn đạt những việc hằng ngày.",
    accent: "emerald",
    topics: [
      { id: "a1-1", title: "Đại từ nhân xưng", f: "I · You · He · She · It · We · They\n(đứng trước động từ, làm chủ ngữ)", e: "She is my teacher.", v: "Cô ấy là giáo viên của tôi." },
      { id: "a1-2", title: "Động từ BE: am, is, are", f: "I + am\nHe / She / It + is\nYou / We / They + are\n(−) thêm not sau be · (?) đưa be lên đầu câu", e: "I am a student.", v: "Tôi là học sinh." },
      { id: "a1-3", title: "Động từ DO: do, does, did", f: "do → I / You / We / They\ndoes → He / She / It\ndid → quá khứ (mọi ngôi)\n(dùng để lập câu phủ định và câu hỏi)", e: "Does she like tea?", v: "Cô ấy có thích trà không?" },
      { id: "a1-4", title: "Động từ HAVE: have, has, had", f: "have → I / You / We / They\nhas → He / She / It\nhad → quá khứ (mọi ngôi)", e: "He has a new car.", v: "Anh ấy có một chiếc xe mới." },
      { id: "a1-5", title: "Cấu trúc câu S + V + O", f: "S + V + O\nChủ ngữ + Động từ + Tân ngữ", e: "I love music.", v: "Tôi yêu âm nhạc." },
      { id: "a1-6", title: "Khẳng định · phủ định · nghi vấn", f: "(+) S + V(s/es) + O\n(−) S + do/does + not + V + O\n(?) Do/Does + S + V + O ?\nVới BE: S + am/is/are (+ not) · Am/Is/Are + S ?", e: "She does not like coffee.", v: "Cô ấy không thích cà phê." },
      { id: "a1-7", title: "Hiện tại đơn", f: "(+) S + V(s/es)\n(−) S + don't / doesn't + V\n(?) Do / Does + S + V ?\nDùng cho: thói quen, sự thật hiển nhiên", e: "He works every day.", v: "Anh ấy làm việc mỗi ngày." },
      { id: "a1-8", title: "Từ để hỏi", f: "What · Where · When · Why · Who · How\nWh-word + do/does/is/are + S + … ?", e: "Where do you live?", v: "Bạn sống ở đâu?" },
      { id: "a1-9", title: "Danh từ số ít, số nhiều", f: "Số nhiều = N + s / es\n(bus → buses · city → cities)\nBất quy tắc: man → men · child → children", e: "I have two books.", v: "Tôi có hai quyển sách." },
      { id: "a1-10", title: "A · An · The", f: "a + âm phụ âm (a book)\nan + âm nguyên âm (an apple)\nthe = đã xác định / đã nhắc tới (the sun)", e: "I eat an apple every day.", v: "Tôi ăn một quả táo mỗi ngày." },
    ],
  },
  {
    id: "a2",
    rank: 2,
    rankName: "Phải sử dụng thành thạo",
    priority: "Ưu tiên cao",
    code: "A2",
    name: "Giao tiếp",
    when: "Học tiếp · Khoảng 10–15 ngày",
    goal: "Giao tiếp cơ bản, kể chuyện đã xảy ra, nói về kế hoạch và nhu cầu.",
    accent: "sky",
    topics: [
      { id: "a2-1", title: "Hiện tại tiếp diễn", f: "S + am / is / are + V-ing\nDùng cho: hành động đang diễn ra", e: "I am studying now.", v: "Bây giờ tôi đang học." },
      { id: "a2-2", title: "Quá khứ đơn", f: "(+) S + V2 / V-ed\n(−) S + did not + V\n(?) Did + S + V ?", e: "She visited Hue last year.", v: "Năm ngoái cô ấy đã đến Huế." },
      { id: "a2-3", title: "Tương lai đơn (will)", f: "S + will + V\n(−) will not = won't\nDùng cho: quyết định tức thời, dự đoán", e: "I will call you tomorrow.", v: "Ngày mai tôi sẽ gọi bạn." },
      { id: "a2-4", title: "Be going to", f: "S + am / is / are + going to + V\nDùng cho: kế hoạch, dự định đã có từ trước", e: "We are going to travel next week.", v: "Tuần sau chúng tôi sẽ đi du lịch." },
      { id: "a2-5", title: "Can · Could · Should · Must · Would", f: "S + can / could / should / must / would + V\nCan: khả năng · Could: lịch sự / quá khứ\nShould: lời khuyên · Must: bắt buộc\nWould: lịch sự / giả định", e: "You should rest more.", v: "Bạn nên nghỉ ngơi nhiều hơn." },
      { id: "a2-6", title: "Giới từ In · On · At · To · For · From · With", f: "In: tháng, năm, bên trong\nOn: thứ, ngày, trên bề mặt\nAt: giờ, địa điểm cụ thể\nTo: đến · For: cho / trong (khoảng) · From: từ · With: cùng", e: "I wake up at 6 on Monday.", v: "Tôi thức dậy lúc 6 giờ vào thứ Hai." },
      { id: "a2-7", title: "There is / There are", f: "There is + danh từ số ít / không đếm được\nThere are + danh từ số nhiều", e: "There are two chairs in the room.", v: "Có hai cái ghế trong phòng." },
      { id: "a2-8", title: "Some · Any · Much · Many", f: "Some → câu khẳng định\nAny → câu phủ định, câu hỏi\nMuch + N không đếm được\nMany + N đếm được số nhiều", e: "We don't have any milk.", v: "Chúng tôi không còn chút sữa nào." },
      { id: "a2-9", title: "So sánh hơn, so sánh nhất", f: "Tính từ ngắn: adj-er + than · the adj-est\nTính từ dài: more + adj + than · the most + adj", e: "She is taller than me.", v: "Cô ấy cao hơn tôi." },
      { id: "a2-10", title: "Want to · Need to · Have to", f: "want to + V → muốn\nneed to + V → cần\nhave to + V → buộc phải", e: "I have to go now.", v: "Bây giờ tôi phải đi." },
    ],
  },
  {
    id: "b1",
    rank: 3,
    rankName: "Mở rộng khả năng",
    priority: "Ưu tiên trung bình",
    code: "B1",
    name: "Trung cấp",
    when: "Học sau · Khoảng 20–30 ngày",
    goal: "Đọc hiểu nội dung dài hơn, viết đoạn văn và diễn đạt ý kiến.",
    accent: "amber",
    topics: [
      { id: "b1-1", title: "Hiện tại hoàn thành", f: "S + have / has + V3 / V-ed\nDùng cho: việc đã xảy ra và còn liên quan hiện tại", e: "I have lived here for five years.", v: "Tôi đã sống ở đây được năm năm." },
      { id: "b1-2", title: "Quá khứ tiếp diễn", f: "S + was / were + V-ing\nDùng cho: hành động đang diễn ra tại một thời điểm trong quá khứ", e: "I was reading when he called.", v: "Tôi đang đọc sách thì anh ấy gọi." },
      { id: "b1-3", title: "Câu điều kiện loại 0, 1, 2", f: "Loại 0: If + HT đơn, HT đơn\nLoại 1: If + HT đơn, will + V\nLoại 2: If + QK đơn, would + V", e: "If I were rich, I would travel the world.", v: "Nếu tôi giàu, tôi sẽ đi khắp thế giới." },
      { id: "b1-4", title: "Câu bị động", f: "S + be + V3 / V-ed (+ by O)\n(be chia theo thì của câu)", e: "The book was written by him.", v: "Cuốn sách được viết bởi anh ấy." },
      { id: "b1-5", title: "Mệnh đề quan hệ: Who · Which · That", f: "Who → thay cho người\nWhich → thay cho vật\nThat → thay cho người hoặc vật", e: "The man who called is my uncle.", v: "Người đàn ông gọi điện là chú của tôi." },
      { id: "b1-6", title: "Động từ + To V / V-ing", f: "want / decide / hope + to V\nenjoy / finish / avoid + V-ing", e: "I enjoy reading at night.", v: "Tôi thích đọc sách vào ban đêm." },
      { id: "b1-7", title: "Phrasal verbs thông dụng", f: "V + giới từ / trạng từ = nghĩa mới\nget up · give up · look for · turn on · find out", e: "Don't give up!", v: "Đừng bỏ cuộc!" },
      { id: "b1-8", title: "Collocations", f: "Những từ đi cùng nhau một cách tự nhiên:\nmake a decision · do homework · take a break · have lunch", e: "Let's take a break.", v: "Chúng ta nghỉ giải lao nhé." },
      { id: "b1-9", title: "Because · Although · However · Therefore", f: "Because + mệnh đề → vì\nAlthough + mệnh đề → mặc dù\nHowever, … → tuy nhiên\nTherefore, … → do đó", e: "Although it rained, we went out.", v: "Mặc dù trời mưa, chúng tôi vẫn ra ngoài." },
      { id: "b1-10", title: "Câu tường thuật", f: "S + said (that) + S + V (lùi một thì)\nam/is → was · will → would · do → did", e: "She said that she was tired.", v: "Cô ấy nói rằng cô ấy mệt." },
    ],
  },
  {
    id: "b2",
    rank: 4,
    rankName: "Nâng cao",
    priority: "Ưu tiên sau cùng",
    code: "B2–C2",
    name: "Học khi nền tảng đã vững",
    when: "Học khi nền tảng đã vững",
    goal: "Sử dụng tiếng Anh linh hoạt trong công việc, học thuật và giao tiếp chuyên sâu.",
    accent: "violet",
    topics: [
      { id: "b2-1", title: "Các thì hoàn thành tiếp diễn", f: "HT: S + have / has + been + V-ing\nQK: S + had + been + V-ing\nNhấn mạnh sự kéo dài của hành động", e: "I have been waiting for an hour.", v: "Tôi đã đợi được một tiếng rồi." },
      { id: "b2-2", title: "Câu điều kiện loại 3 và hỗn hợp", f: "Loại 3: If + had + V3, would have + V3\nHỗn hợp: If + had + V3, would + V", e: "If I had studied, I would have passed.", v: "Nếu tôi đã học, tôi đã đậu rồi." },
      { id: "b2-3", title: "Đảo ngữ", f: "Never / Rarely / Hardly / Not only + trợ động từ + S + V", e: "Never have I seen such a view.", v: "Tôi chưa bao giờ thấy cảnh nào như vậy." },
      { id: "b2-4", title: "Câu giả định", f: "S + suggest / insist / demand + (that) + S + V nguyên mẫu\nI wish / If only + QK đơn (điều không có thật)", e: "I suggest that he go home.", v: "Tôi đề nghị anh ấy về nhà." },
      { id: "b2-5", title: "Mệnh đề danh từ", f: "that / what / whether / how + S + V\n(làm chủ ngữ hoặc tân ngữ của câu)", e: "What he said surprised me.", v: "Điều anh ấy nói làm tôi ngạc nhiên." },
      { id: "b2-6", title: "Cấu trúc nhấn mạnh", f: "It is / was + từ cần nhấn mạnh + that …\nWhat + S + V + is / was …", e: "It was Tom that broke the window.", v: "Chính Tom đã làm vỡ cửa sổ." },
      { id: "b2-7", title: "Thành ngữ và tiếng lóng", f: "Cụm cố định, nghĩa không đoán được từ từng từ:\nbreak the ice · a piece of cake · hit the road", e: "The exam was a piece of cake.", v: "Bài thi dễ như ăn bánh." },
      { id: "b2-8", title: "Academic English", f: "Dùng câu bị động, danh từ hóa, từ nối trang trọng:\nmoreover · nevertheless · in addition · consequently", e: "Nevertheless, the results were significant.", v: "Tuy vậy, kết quả vẫn có ý nghĩa." },
      { id: "b2-9", title: "Business English nâng cao", f: "I would like to + V …\nWe would appreciate it if you could + V …\nPlease find attached …", e: "We would appreciate it if you could reply soon.", v: "Chúng tôi sẽ rất biết ơn nếu bạn phản hồi sớm." },
      { id: "b2-10", title: "Sắc thái và cách diễn đạt tự nhiên", f: "Chọn từ và giọng điệu theo ngữ cảnh:\nmodal lịch sự · hedging (seems, tends to) · từ đồng nghĩa khác sắc thái", e: "It might be worth considering another option.", v: "Có lẽ đáng để cân nhắc một phương án khác." },
    ],
  },
];

export type MemoryItem = { en: string; vi: string };
export type MemoryGroup = { id: string; title: string; hint: string; items: MemoryItem[] };

export const MEMORY_GROUPS: MemoryGroup[] = [
  {
    id: "pronoun",
    title: "Đại từ nhân xưng",
    hint: "Làm chủ ngữ, đứng trước động từ",
    items: [
      { en: "I", vi: "Tôi" },
      { en: "You", vi: "Bạn" },
      { en: "He", vi: "Anh ấy" },
      { en: "She", vi: "Cô ấy" },
      { en: "It", vi: "Nó" },
      { en: "We", vi: "Chúng tôi" },
      { en: "They", vi: "Họ" },
    ],
  },
  {
    id: "demo",
    title: "Từ chỉ định",
    hint: "This / These: gần · That / Those: xa",
    items: [
      { en: "This", vi: "Cái này" },
      { en: "That", vi: "Cái kia" },
      { en: "These", vi: "Những cái này" },
      { en: "Those", vi: "Những cái kia" },
    ],
  },
  {
    id: "wh",
    title: "Từ để hỏi",
    hint: "Đứng đầu câu hỏi",
    items: [
      { en: "What", vi: "Cái gì" },
      { en: "Where", vi: "Ở đâu" },
      { en: "When", vi: "Khi nào" },
      { en: "Why", vi: "Tại sao" },
      { en: "Who", vi: "Ai" },
      { en: "How", vi: "Như thế nào" },
    ],
  },
  {
    id: "verb",
    title: "12 động từ cần thuộc",
    hint: "Dùng gần như trong mọi câu",
    items: [
      { en: "Be", vi: "Là, thì, ở" },
      { en: "Do", vi: "Làm" },
      { en: "Have", vi: "Có" },
      { en: "Get", vi: "Nhận, trở nên" },
      { en: "Make", vi: "Tạo ra" },
      { en: "Go", vi: "Đi" },
      { en: "Come", vi: "Đến" },
      { en: "Take", vi: "Lấy, mang" },
      { en: "Give", vi: "Cho" },
      { en: "Know", vi: "Biết" },
      { en: "Want", vi: "Muốn" },
      { en: "Need", vi: "Cần" },
    ],
  },
];
