/** All user-facing bot texts (Ukrainian). */
export const texts = {
  start: [
    "👋 Привіт! Я допоможу знайти навчальні матеріали з каналу.",
    "",
    "Обери розділ нижче або просто напиши, що шукаєш.",
  ].join("\n"),
  /** Added to the welcome text when the Mini App is configured. */
  startApp: [
    "Кнопка «🧪 Тести» відкриває навчальний застосунок. У ньому:",
    "📖 Уроки — текст теми перед тестом, де він уже є",
    "🧪 Тести — за предметами й темами, з поясненнями",
    "⏱ КРОК — пробні іспити на час",
    "🔬 Лабораторія — симулятор ЕКГ, 3D-атлас, медичні калькулятори",
  ].join("\n"),
  help: [
    "❓ Як користуватися ботом:",
    "",
    "📚 Каталог — курс → предмет → тип → матеріали",
    "🔍 Пошук — напиши запит у чат або /search <запит>",
  ].join("\n"),
  menu: {
    catalog: "📚 Каталог",
    search: "🔍 Пошук",
    tests: "🧪 Тести",
    help: "❓ Допомога",
  },
  notMember: [
    "🔒 Бот доступний лише учасникам каналу.",
    "",
    "Попроси в адміністратора каналу посилання-запрошення, приєднайся й натисни /start ще раз.",
  ].join("\n"),
  /** Used instead of `notMember` when an invite link is configured. */
  notMemberWithLink: [
    "🔒 Бот доступний лише учасникам каналу.",
    "",
    "Приєднайся за кнопкою нижче й натисни /start ще раз.",
  ].join("\n"),
  joinChannel: "Приєднатися до каналу",
  catalog: {
    chooseCourse: "📚 Каталог\n\nОбери курс:",
    course: (n: number) => `${n} курс`,
    noCourse: "Без курсу",
    changeCourse: "🎓 Змінити курс",
    back: "⬅️ Назад",
    menu: "🏠 Меню",
    previous: "◀️",
    next: "▶️",
    chooseSubject: "Обери предмет:",
    chooseType: "Обери тип матеріалів:",
    chooseMaterial: "Натисни на матеріал, щоб отримати його:",
    /** Header of a catalog screen: course, subject and type chosen so far. */
    path: (parts: readonly string[]) => `🎓 ${parts.join(" · ")}`,
    page: (page: number, pages: number) => `Сторінка ${page} з ${pages}`,
    empty: "Тут поки порожньо 🙂",
    untitled: (id: number) => `Матеріал #${id}`,
  },
  /** Catalog names of material types; `other` is for materials without a type. */
  materialTypes: {
    lecture: "📖 Лекції",
    study_guide: "📘 Методички",
    tests: "📝 Тести",
    presentation: "📊 Презентації",
    practical: "🧪 Практичні",
    notes: "🗒 Конспекти",
    textbook: "📚 Підручники",
    questions: "❓ Питання",
    other: "📁 Інше",
  },
  materialGone: "😕 Цей матеріал більше недоступний",
  genericError: "Щось пішло не так, спробуй ще раз",
  comingSoon: "🚧 Скоро буде",
  noSubject: (messageId: number) => `⚠️ Пост #${messageId} без предмета`,
  notIndexed: (messageId: number) => `❌ Пост #${messageId} не збережено, перешли його мені`,
  assignSubject: "🏷 Призначити предмет",
  commands: {
    start: "Головне меню",
    search: "Пошук матеріалів",
    help: "Допомога",
  },
} as const;
