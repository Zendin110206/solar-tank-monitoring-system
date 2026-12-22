import { describe, expect, it } from "vitest";

import {
  countUnread,
  groupMessagesByDay,
  isWaitingForAnswer,
} from "../domain/chat-messages";
import type { HelpdeskMessage, HelpdeskSenderType } from "../types/helpdesk";

const message = (
  senderType: HelpdeskSenderType,
  createdAtWib: string,
): HelpdeskMessage => ({
  body: "isi",
  createdAt: new Date(`${createdAtWib}+07:00`).toISOString(),
  id: `${senderType}-${createdAtWib}`,
  senderLabel: senderType,
  senderType,
  sessionId: "hds-1",
});

describe("pesan di obrolan bantuan", () => {
  it("mengelompokkan pesan per tanggal WIB, juga di sekitar tengah malam", () => {
    const days = groupMessagesByDay(
      [
        message("user", "2026-12-20T09:00:00"),
        message("admin", "2026-12-22T23:59:00"),
        message("user", "2026-12-23T00:01:00"),
        message("admin", "2026-12-23T01:00:00"),
      ],
      new Date("2026-12-23T01:30:00+07:00"),
    );

    expect(days.map((day) => [day.label, day.messages.length])).toEqual([
      ["20 Desember 2026", 1],
      ["Kemarin", 1],
      ["Hari ini", 2],
    ]);
  });

  it("menunggu jawaban hanya bila pesan terakhir dari orang ini", () => {
    const question = message("user", "2026-12-23T01:00:00");
    const answer = message("admin", "2026-12-23T01:05:00");

    expect(isWaitingForAnswer([])).toBe(false);
    expect(isWaitingForAnswer([question])).toBe(true);
    expect(isWaitingForAnswer([question, answer])).toBe(false);
  });

  it("menghitung balasan baru tanpa menghitung pesan sendiri", () => {
    const messages = [
      message("system", "2026-12-23T01:00:00"),
      message("user", "2026-12-23T01:01:00"),
      message("admin", "2026-12-23T01:05:00"),
      message("user", "2026-12-23T01:06:00"),
      message("admin", "2026-12-23T01:07:00"),
    ];

    expect(countUnread(messages, 2)).toBe(2);
    expect(countUnread(messages, messages.length)).toBe(0);
  });
});
