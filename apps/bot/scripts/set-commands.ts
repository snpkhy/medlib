/**
 * Sets bot commands: one list for everyone, an extended list for each admin.
 *
 * Usage:
 *   BOT_TOKEN=... ADMIN_IDS=1,2 [MINIAPP_URL=https://...] pnpm set-commands
 *
 * With MINIAPP_URL the chat menu button opens the tests Mini App.
 */
const USER_COMMANDS = [
  { command: "start", description: "Головне меню" },
  { command: "search", description: "Пошук матеріалів" },
  { command: "help", description: "Допомога" },
];

const ADMIN_COMMANDS = [
  ...USER_COMMANDS,
  { command: "stats", description: "Статистика" },
  { command: "untagged", description: "Матеріали без предмета" },
  { command: "set", description: "Змінити метадані" },
  { command: "hide", description: "Приховати матеріал" },
  { command: "unhide", description: "Показати матеріал" },
  { command: "delete", description: "Позначити як видалений" },
  { command: "subjects", description: "Список предметів" },
  { command: "subject_add", description: "Додати предмет" },
  { command: "subject_alias", description: "Додати аліас предмета" },
];

async function call(token: string, method: string, payload: unknown): Promise<void> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  console.log(method, JSON.stringify(payload).slice(0, 80), body);
  if (!res.ok) process.exit(1);
}

async function main(): Promise<void> {
  const token = process.env.BOT_TOKEN;
  if (!token) {
    console.error("Usage: BOT_TOKEN=... ADMIN_IDS=1,2 pnpm set-commands");
    process.exit(1);
  }
  const adminIds = (process.env.ADMIN_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number);

  await call(token, "setMyCommands", {
    commands: USER_COMMANDS,
    scope: { type: "all_private_chats" },
  });
  const miniAppUrl = process.env.MINIAPP_URL?.trim();
  if (miniAppUrl) {
    await call(token, "setChatMenuButton", {
      menu_button: { type: "web_app", text: "Тести", web_app: { url: miniAppUrl } },
    });
  }
  for (const id of adminIds) {
    await call(token, "setMyCommands", {
      commands: ADMIN_COMMANDS,
      scope: { type: "chat", chat_id: id },
    });
  }
}

await main();
