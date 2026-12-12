import { randomBytes } from "node:crypto";

const ALPHA = "abcdefghjkmnpqrstuvwxyz23456789";

const rand = (n: number) => Array.from(randomBytes(n), (b) => ALPHA[b % ALPHA.length]).join("");

/** Row ids. */
export const newId = () => rand(14);
/** Unguessable link tokens for customers and shops (~150 bits). */
export const newToken = () => rand(30);
