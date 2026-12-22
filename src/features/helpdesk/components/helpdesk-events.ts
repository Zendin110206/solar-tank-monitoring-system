// Sinyal dari bagian lain halaman ke jendela obrolan bantuan.
// "open" membuka obrolan yang sama seperti tombol bulatnya (kartu bantuan di
// sidebar). "forget" melupakan obrolan di browser ini saat orang keluar, supaya
// orang berikutnya tidak melihatnya.
export const HELPDESK_OPEN_EVENT = "ftm:helpdesk-open";
export const HELPDESK_FORGET_EVENT = "ftm:helpdesk-forget";
export const HELPDESK_TOKEN_KEY = "solartank_helpdesk_session_token";

export function openHelpdesk() {
  window.dispatchEvent(new Event(HELPDESK_OPEN_EVENT));
}

export function forgetHelpdesk() {
  window.localStorage.removeItem(HELPDESK_TOKEN_KEY);
  window.dispatchEvent(new Event(HELPDESK_FORGET_EVENT));
}
