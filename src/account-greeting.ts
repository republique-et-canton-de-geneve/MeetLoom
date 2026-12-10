export function accountGreetingName(displayName: string) {
  const firstWord = displayName.trim().split(/\s+/u, 1)[0];
  if (!firstWord.includes("@")) return firstWord;
  // Older organizational accounts may have used their address as a name.
  // Use only a conventional name-based alias in the greeting.
  const alias =
    /^([\p{L}][\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*)\.[\p{L}][\p{L}\p{M}.-]*@[^@\s]+\.[^@\s]+$/u.exec(
      firstWord,
    )?.[1];
  return (
    alias?.replace(
      /(^|-)(\p{L})/gu,
      (_, separator: string, letter: string) =>
        separator + letter.toUpperCase(),
    ) ?? ""
  );
}
