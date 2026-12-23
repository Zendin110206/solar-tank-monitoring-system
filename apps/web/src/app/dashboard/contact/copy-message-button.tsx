"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { SECONDARY_BUTTON_CLASS } from "@/components/ui/button-class";

export function CopyMessageButton({ message }: { message: string }) {
  const [isCopied, setIsCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(message);
    setIsCopied(true);
    window.setTimeout(() => setIsCopied(false), 2000);
  }

  return (
    <button
      className={SECONDARY_BUTTON_CLASS}
      onClick={() => void copy()}
      type="button"
    >
      {isCopied ? (
        <Check aria-hidden="true" className="size-4" />
      ) : (
        <Copy aria-hidden="true" className="size-4" />
      )}
      {isCopied ? "Tersalin" : "Salin pesan"}
    </button>
  );
}
