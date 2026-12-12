import { permanentRedirect } from "next/navigation";

/** The shop page moved to /partners (the page cold emails link to). */
export default function Shops() {
  permanentRedirect("/partners");
}
