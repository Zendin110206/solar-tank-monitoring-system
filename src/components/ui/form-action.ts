import { unstable_rethrow } from "next/navigation";
import { type FormEvent, startTransition } from "react";

export type ActionAnswer = {
  message: string;
  status: "error" | "idle" | "success";
};

const NO_ANSWER =
  "Server belum menjawab. Muat ulang halaman ini untuk melihat apakah aksinya sudah tersimpan.";

// Server yang tidak menjawab menjadi pesan di formulirnya, bukan halaman galat yang
// menghapus semua isian.
export function answerAlways<T extends ActionAnswer>(
  action: (state: Awaited<T>, formData: FormData) => Promise<T>,
  noAnswerMessage: string = NO_ANSWER,
) {
  return async (state: Awaited<T>, formData: FormData): Promise<T> => {
    try {
      return await action(state, formData);
    } catch (cause) {
      unstable_rethrow(cause);
      return { message: noAnswerMessage, status: "error" } as T;
    }
  };
}

// React mengosongkan isian formulir setelah `action` selesai, juga saat server
// menolaknya. Dikirim lewat onSubmit, yang sudah diketik tetap ada:
//   <form onSubmit={keepInputs(action)}>
export function keepInputs(action: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  };
}
