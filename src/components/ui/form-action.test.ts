import { redirect } from "next/navigation";
import { describe, expect, it, vi } from "vitest";

import { answerAlways, type ActionAnswer } from "./form-action";

const IDLE: ActionAnswer = { message: "", status: "idle" };

describe("aksi formulir", () => {
  it("meneruskan jawaban server", async () => {
    const answer: ActionAnswer = { message: "Tersimpan.", status: "success" };
    const action = vi.fn(async () => answer);

    expect(await answerAlways(action)(IDLE, new FormData())).toBe(answer);
  });

  it("menjadikan server yang tidak menjawab sebuah pesan", async () => {
    const action = async (): Promise<ActionAnswer> => {
      throw new TypeError("Failed to fetch");
    };

    expect(await answerAlways(action)(IDLE, new FormData())).toEqual({
      message: expect.stringContaining("Server belum menjawab"),
      status: "error",
    });
    expect(
      (await answerAlways(action, "Coba lagi.")(IDLE, new FormData())).message,
    ).toBe("Coba lagi.");
  });

  // Sesi yang berakhir dijawab dengan pengalihan ke halaman masuk.
  it("tetap mengikuti pengalihan halaman", async () => {
    const action = async (): Promise<ActionAnswer> => redirect("/login");

    await expect(
      answerAlways(action)(IDLE, new FormData()),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT"),
    });
  });
});
