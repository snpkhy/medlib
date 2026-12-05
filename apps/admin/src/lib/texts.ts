/** Texts of the admin in Ukrainian and English. Every text needs both. */
import type { LocalText } from "@medlib/shared";

const uk = {
  brand: "MedLib",
  brandSub: "Адмінка",
  content: "Контент",
  contentIntro: "Предмети, теми й питання, які студенти бачать у застосунку.",
  menu: "Відкрити меню",
  closeMenu: "Закрити меню",
  language: "Мова",
  locale: "uk-UA",
  examsShort: "Іспити",
  loading: "Завантаження…",
  loadFailed: "Не вдалося завантажити. Спробуйте ще раз.",
  retry: "Спробувати ще",
  back: "Назад",
  save: "Зберегти",
  saving: "Зберігаю…",
  saved: "Збережено",
  delete: "Видалити",
  add: "Додати",
  cancel: "Скасувати",
  errorPrefix: "Помилка",
  serverError: "Щось зламалося на сервері. Спробуйте ще раз; подробиці є в розділі «Логи».",
  notFound: "Такого запису немає. Можливо, його вже видалили.",

  sessionExpired: "Сесія закінчилась. Оновіть сторінку, щоб увійти знову.",
  notConfigured: "Вхід в адмінку ще не налаштовано. Зверніться до адміністратора.",
  unauthorized: "Немає доступу. Увійдіть через Google ще раз (оновіть сторінку).",
  notAUser: (email: string) =>
    `Акаунт ${email} не має доступу до адмінки. Попросіть адміністратора додати саме цю адресу.`,
  forbidden: "Ваша роль цього не дозволяє.",
  readOnly: "Ваша роль — перегляд: змінювати нічого не можна.",
  signOut: "Вийти",
  theme: "Тема",
  themeNames: { system: "Як у системі", light: "Світла", dark: "Темна" },
  roleNames: { admin: "Адміністратор", editor: "Редактор", viewer: "Перегляд" },
  roleHelp:
    "Адміністратор: усе й керування користувачами. Редактор: змінює контент. Перегляд: лише дивиться.",
  users: "Користувачі",
  whoHasAccess: "Хто має доступ",
  usersIntro:
    "Вхід лише через Google. Додайте адресу Google-акаунта людини й оберіть роль; без цього вона не зможе нічого відкрити.",
  owner: "власник",
  ownerNote: "Власник завжди має повний доступ; його не можна змінити чи видалити.",
  you: "це ви",
  addUser: "Додати користувача",
  email: "Email Google-акаунта",
  role: "Роль",
  addedBy: (by: string) => `додав(ла) ${by}`,
  confirmDeleteUser: (email: string) => `Забрати доступ у ${email}?`,

  logs: "Логи",
  logsIntro:
    "Що змінювали в адмінці, що не вдалося зберегти і чому, і збої на сервері за останні 30 днів.",
  logFilters: { all: "Усі", info: "Зміни", warn: "Відмови", error: "Збої" },
  logFilter: "Показати",
  logCols: { when: "Коли", type: "Тип", event: "Подія", who: "Хто" },
  logLevelNames: { info: "Зміна", warn: "Відмова", error: "Збій" },
  system: "система",
  refresh: "Оновити",
  more: "Показати ще",
  noLogs: "Тут поки нічого немає.",
  open: "Відкрити",
  justNow: "щойно",
  minutesAgo: (n: number) => `${n} хв тому`,
  hoursAgo: (n: number) => `${n} год тому`,
  logSubject: (name: string) => `предмет «${name}»`,
  logTopic: (name: string) => `тему «${name}»`,
  logTopicQuestions: (name: string) => `питання теми «${name}»`,
  logQuestion: (n: string, topic: string) => `питання ${n} у темі «${topic}»`,
  logExam: (name: string) => `іспит «${name}»`,
  logCatalog: "список предметів",
  logSaved: (what: string) => `Збережено ${what}`,
  logRemoved: (what: string) => `Видалено ${what}`,
  logUserSaved: (email: string) => `Надано або змінено доступ: ${email}`,
  logUserRemoved: (email: string) => `Забрано доступ: ${email}`,
  logNotSaved: (what: string) => `Не вдалося зберегти ${what}`,
  logNotRemoved: (what: string) => `Не вдалося видалити ${what}`,
  logFailed: (what: string) => `Збій на сервері: ${what}`,
  logServerDetail: (message: string) => `Технічні деталі для розробника: ${message}`,
  logForbidden: "Роль цієї людини не дозволяє таку дію.",
  logGone: "Такого запису вже немає: можливо, його видалили.",
  logTooLarge: "Запис завеликий.",
  logBadBody: "Дані надійшли пошкодженими. Спробуйте зберегти ще раз.",
  logStranger: (email: string) => `Спроба увійти без доступу: ${email}`,
  logStrangerDetail: "Людина увійшла через Google, але її немає в списку користувачів.",

  subjects: "Предмети",
  newSubject: "Новий предмет",
  subject: "Предмет",
  topics: "Теми",
  newTopic: "Нова тема",
  topic: "Тема",
  questions: "Питання",
  newQuestion: "Нове питання",
  question: "Питання",
  exams: "Іспити (КРОК / STEP)",
  newExam: "Новий іспит",
  exam: "Іспит",

  id: "Коротка назва латиницею",
  idHint: "Для адреси сторінки, наприклад anatomy. Після створення не змінюється.",
  idFixed: "Не змінюється після створення",
  nameUk: "Назва українською",
  nameEn: "Назва англійською (необов’язково)",
  num: "Номер теми (необов’язково)",
  titleUk: "Назва теми українською",
  titleEn: "Назва теми англійською (необов’язково)",
  qNumber: "Номер питання",
  qText: "Текст питання",
  options: "Варіанти відповіді",
  correct: "Правильна",
  optionText: "Варіант",
  optionWhy: "Пояснення",
  addOption: "Додати варіант",
  removeOption: "Прибрати варіант",
  withEn: "Є англійська версія",
  enQ: "Текст питання англійською",
  enOption: "Варіант англійською",
  enWhy: "Пояснення англійською",
  examSubjects: "Предмети, з яких беруться питання",

  topicCount: (n: number) => `тем: ${n}`,
  questionCount: (n: number) => `питань: ${n}`,
  bothLangs: "українська та англійська",
  ukOnly: "лише українська",
  noItems: "Поки порожньо.",

  confirmDeleteSubject: (name: string, topics: number) =>
    `Видалити предмет «${name}» разом з усіма темами (${topics}) і питаннями? Це не можна скасувати.`,
  confirmDeleteTopic: (name: string, questions: number) =>
    `Видалити тему «${name}» разом з усіма питаннями (${questions})? Це не можна скасувати.`,
  confirmDeleteQuestion: (n: string) => `Видалити питання ${n}? Це не можна скасувати.`,
  confirmDeleteExam: (name: string) => `Видалити іспит «${name}»? Це не можна скасувати.`,
  usedByExams: (names: string) =>
    `Цей предмет використовують іспити: ${names}. Спочатку приберіть його з них.`,
  publicDelay: "Студенти побачать зміни в застосунку протягом хвилини.",
};

export type Texts = typeof uk;

const en: Texts = {
  brand: "MedLib",
  brandSub: "Admin",
  content: "Content",
  contentIntro: "Subjects, topics and questions that students see in the app.",
  menu: "Open menu",
  closeMenu: "Close menu",
  language: "Language",
  locale: "en-GB",
  examsShort: "Exams",
  loading: "Loading…",
  loadFailed: "Could not load. Please try again.",
  retry: "Try again",
  back: "Back",
  save: "Save",
  saving: "Saving…",
  saved: "Saved",
  delete: "Delete",
  add: "Add",
  cancel: "Cancel",
  errorPrefix: "Error",
  serverError: "Something broke on the server. Try again; the details are under “Logs”.",
  notFound: "There is no such item. It may have been deleted.",

  sessionExpired: "Your session has ended. Reload the page to sign in again.",
  notConfigured: "Sign-in to the admin is not set up yet. Ask an administrator.",
  unauthorized: "No access. Sign in with Google again (reload the page).",
  notAUser: (email: string) =>
    `The account ${email} has no access to the admin. Ask an administrator to add exactly this address.`,
  forbidden: "Your role does not allow this.",
  readOnly: "Your role is viewer: you cannot change anything.",
  signOut: "Sign out",
  theme: "Theme",
  themeNames: { system: "System", light: "Light", dark: "Dark" },
  roleNames: { admin: "Administrator", editor: "Editor", viewer: "Viewer" },
  roleHelp:
    "Administrator: everything, including users. Editor: changes content. Viewer: can only look.",
  users: "Users",
  whoHasAccess: "Who has access",
  usersIntro:
    "Sign-in is with Google only. Add the person's Google address and pick a role; without it they cannot open anything.",
  owner: "owner",
  ownerNote: "The owner always has full access and cannot be changed or removed.",
  you: "you",
  addUser: "Add a user",
  email: "Google account email",
  role: "Role",
  addedBy: (by: string) => `added by ${by}`,
  confirmDeleteUser: (email: string) => `Remove access for ${email}?`,

  logs: "Logs",
  logsIntro:
    "What was changed in the admin, what could not be saved and why, and server failures over the last 30 days.",
  logFilters: { all: "All", info: "Changes", warn: "Refused", error: "Failures" },
  logFilter: "Show",
  logCols: { when: "When", type: "Type", event: "Event", who: "Who" },
  logLevelNames: { info: "Change", warn: "Refused", error: "Failure" },
  system: "system",
  refresh: "Refresh",
  more: "Show more",
  noLogs: "Nothing here yet.",
  open: "Open",
  justNow: "just now",
  minutesAgo: (n: number) => `${n} min ago`,
  hoursAgo: (n: number) => `${n} h ago`,
  logSubject: (name: string) => `subject “${name}”`,
  logTopic: (name: string) => `topic “${name}”`,
  logTopicQuestions: (name: string) => `questions of the topic “${name}”`,
  logQuestion: (n: string, topic: string) => `question ${n} in the topic “${topic}”`,
  logExam: (name: string) => `exam “${name}”`,
  logCatalog: "the list of subjects",
  logSaved: (what: string) => `Saved ${what}`,
  logRemoved: (what: string) => `Deleted ${what}`,
  logUserSaved: (email: string) => `Access given or changed: ${email}`,
  logUserRemoved: (email: string) => `Access removed: ${email}`,
  logNotSaved: (what: string) => `Could not save ${what}`,
  logNotRemoved: (what: string) => `Could not delete ${what}`,
  logFailed: (what: string) => `Server failure: ${what}`,
  logServerDetail: (message: string) => `Technical details for a developer: ${message}`,
  logForbidden: "This person's role does not allow it.",
  logGone: "The item no longer exists; it may have been deleted.",
  logTooLarge: "The item is too large.",
  logBadBody: "The data arrived damaged. Try saving again.",
  logStranger: (email: string) => `Sign-in without access: ${email}`,
  logStrangerDetail: "The person signed in with Google but is not on the list of users.",

  subjects: "Subjects",
  newSubject: "New subject",
  subject: "Subject",
  topics: "Topics",
  newTopic: "New topic",
  topic: "Topic",
  questions: "Questions",
  newQuestion: "New question",
  question: "Question",
  exams: "Exams (KROK / STEP)",
  newExam: "New exam",
  exam: "Exam",

  id: "Short name in Latin letters",
  idHint: "Used in the page address, e.g. anatomy. It cannot be changed later.",
  idFixed: "Cannot be changed after creation",
  nameUk: "Name in Ukrainian",
  nameEn: "Name in English (optional)",
  num: "Topic number (optional)",
  titleUk: "Topic title in Ukrainian",
  titleEn: "Topic title in English (optional)",
  qNumber: "Question number",
  qText: "Question text",
  options: "Answer options",
  correct: "Correct",
  optionText: "Option",
  optionWhy: "Explanation",
  addOption: "Add an option",
  removeOption: "Remove option",
  withEn: "Has an English version",
  enQ: "Question text in English",
  enOption: "Option in English",
  enWhy: "Explanation in English",
  examSubjects: "Subjects the questions come from",

  topicCount: (n: number) => `topics: ${n}`,
  questionCount: (n: number) => `questions: ${n}`,
  bothLangs: "Ukrainian and English",
  ukOnly: "Ukrainian only",
  noItems: "Nothing here yet.",

  confirmDeleteSubject: (name: string, topics: number) =>
    `Delete the subject “${name}” with all its topics (${topics}) and questions? This cannot be undone.`,
  confirmDeleteTopic: (name: string, questions: number) =>
    `Delete the topic “${name}” with all its questions (${questions})? This cannot be undone.`,
  confirmDeleteQuestion: (n: string) => `Delete question ${n}? This cannot be undone.`,
  confirmDeleteExam: (name: string) => `Delete the exam “${name}”? This cannot be undone.`,
  usedByExams: (names: string) =>
    `These exams use this subject: ${names}. Remove it from them first.`,
  publicDelay: "Students will see the changes in the app within a minute.",
};

export const LANGS = ["uk", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_KEY = "medlib-admin-lang";
export const LANG_NAMES: Record<Lang, string> = { uk: "UA", en: "EN" };

const DICTS: Record<Lang, Texts> = { uk, en };

/** Reads a saved choice; anything unknown means Ukrainian. */
export function parseLang(value: string | null): Lang {
  return value === "en" ? "en" : "uk";
}

export let lang: Lang = "uk";
/**
 * The texts of the current language. Modules read `t` when they render, so after `setLang` the
 * next render shows the other language (App re-renders on the change).
 */
export let t: Texts = uk;

export function setLang(next: Lang): void {
  lang = next;
  t = DICTS[next];
}

/** A content name in the admin's language, falling back to Ukrainian. */
export function nameOf(text: LocalText): string {
  return lang === "en" && text.en ? text.en : text.uk;
}
