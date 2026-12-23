"use client";

import { MessageCircle } from "lucide-react";

import { LIGHT_BUTTON_CLASS } from "@/components/ui/button-class";
import { openHelpdesk } from "@/features/helpdesk/components/helpdesk-events";

export function OpenChatButton() {
  return (
    <button className={LIGHT_BUTTON_CLASS} onClick={openHelpdesk} type="button">
      <MessageCircle aria-hidden="true" className="size-4" />
      Buka chat
    </button>
  );
}
