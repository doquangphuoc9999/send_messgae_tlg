import { sendTelegramMessage } from "./telegramClient";

async function main(): Promise<void> {
  const messageId = await sendTelegramMessage("Test gửi bill thành công");
  console.log(`Telegram test message sent${messageId ? ` with message_id=${messageId}` : ""}.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
