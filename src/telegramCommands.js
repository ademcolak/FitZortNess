import { USER_COMMANDS } from "./userCommands.js";

const ADMIN_TELEGRAM_COMMANDS = [
  ...USER_COMMANDS.filter((item) => item.command !== "help"),
  { command: "help", description: "Kullanici ve admin komutlarini goster" }
];

export function getTelegramCommandSetupOperations(adminUserIds) {
  return [
    { method: "setMyCommands", body: { commands: USER_COMMANDS, scope: { type: "default" } } },
    ...adminUserIds.map((userId) => ({
      method: "setMyCommands",
      body: {
        commands: ADMIN_TELEGRAM_COMMANDS,
        scope: { type: "chat", chat_id: Number(userId) }
      }
    }))
  ];
}
