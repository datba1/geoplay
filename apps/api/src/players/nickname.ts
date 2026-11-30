/**
 * Allowed nickname characters: letters (with accents, also as combining marks),
 * digits, spaces, emoji and a few punctuation marks people use in names.
 */
export const NICKNAME_PATTERN = /^[\p{L}\p{M}\p{N}\p{Extended_Pictographic}\u200d\ufe0f _.'\u2019!?&()\-]+$/u;
export const NICKNAME_MESSAGE = 'nickname may only contain letters, numbers, spaces, emoji and _ . \' ! ? & ( ) -';

/** Trims, collapses inner whitespace and normalises Unicode (NFC) before validation. */
export const cleanNickname = (value: unknown) =>
  typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : value;

/** Usernames: 3–20 lowercase letters, digits, underscore or dot; not starting/ending with a dot. */
export const USERNAME_PATTERN = /^(?!\.)(?!.*\.$)(?!.*\.\.)[a-z0-9_.]{3,20}$/;
export const USERNAME_MESSAGE = 'username must be 3–20 characters: lowercase letters, numbers, _ or . (no dot at the start or end)';
export const cleanUsername = (value: unknown) =>
  typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : value;
