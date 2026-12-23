import { DISPLAY_TIME_ZONE } from "@/lib/format";
import type { HelpdeskMessage } from "../types/helpdesk";

export type ChatDay = {
  label: string;
  messages: HelpdeskMessage[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function isOwnMessage(message: HelpdeskMessage): boolean {
  return message.senderType === "visitor" || message.senderType === "user";
}

function formatDay(time: number): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    timeZone: DISPLAY_TIME_ZONE,
    year: "numeric",
  }).format(time);
}

function getDayLabel(time: number, now: Date): string {
  const day = formatDay(time);

  if (day === formatDay(now.getTime())) {
    return "Hari ini";
  }

  return day === formatDay(now.getTime() - DAY_MS) ? "Kemarin" : day;
}

export function groupMessagesByDay(
  messages: HelpdeskMessage[],
  now: Date,
): ChatDay[] {
  const days: ChatDay[] = [];

  for (const message of messages) {
    const label = getDayLabel(Date.parse(message.createdAt), now);
    const last = days.at(-1);

    if (last?.label === label) {
      last.messages.push(message);
    } else {
      days.push({ label, messages: [message] });
    }
  }

  return days;
}

// Pesan terakhir berasal dari orang ini, jadi jawabannya masih ditunggu.
export function isWaitingForAnswer(messages: HelpdeskMessage[]): boolean {
  const last = messages.at(-1);

  return last ? isOwnMessage(last) : false;
}

export function countUnread(
  messages: HelpdeskMessage[],
  seenCount: number,
): number {
  return messages.slice(seenCount).filter((message) => !isOwnMessage(message))
    .length;
}
