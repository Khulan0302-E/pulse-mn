// УИХ-ын бүрэлдэхүүний албан ёсны нэгтгэл (parliament.mn/api/parliament/members/statistics/).
// Хүйс, насыг parliament.mn гишүүн тус бүрээр нийтэлдэггүй, зөвхөн нийт дүнгээр өгдөг тул эндээс авна.
// Намын хуваарийг сайтад орсон гишүүдээс шууд тоолно; гишүүд ороогүй үед энэ хуулбарыг ашиглана.
// Шинэчлэх: дээрх холбоосыг нээж тоонуудыг солиод, asOf огноог өөрчилнө.
export const PARLIAMENT_STATS = {
  asOf: '2026-12-02',
  source: 'https://parliament.mn/member/list',
  total: 126,
  party: [
    { name: 'Монгол Ардын нам', count: 68 },
    { name: 'Ардчилсан нам', count: 42 },
    { name: 'Хүн нам', count: 8 },
    { name: 'Иргэний зориг ногоон нам', count: 4 },
    { name: 'Үндэсний эвсэл', count: 4 },
  ],
  sex: { female: 32, male: 94 },
  age: [
    { label: '20–29', count: 1 },
    { label: '30–39', count: 7 },
    { label: '40–49', count: 44 },
    { label: '50–59', count: 30 },
    { label: '60–69', count: 6 },
    { label: '70–79', count: 1 },
  ],
};

// Намын өнгө сонгоогүй үед ашиглах өнгө (өнгө үл ялгагчид шалгасан дараалал)
export const PARTY_FALLBACK_COLORS = ['#e34948', '#2a78d6', '#eda100', '#008300', '#6250d6', '#eb6834', '#1baf7a', '#e87ba4'];
