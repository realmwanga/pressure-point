import { permanentRedirect } from "next/navigation";

/** Old shop sign-up link. Shops now start at /partners, which explains the deal before they sign up. */
export default function OldJoin() {
  permanentRedirect("/partners");
}
