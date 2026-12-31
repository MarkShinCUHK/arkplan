/** What the game accepts as a character name. */
export const isName = (name: string) => /^[가-힣A-Za-z0-9]{2,24}$/.test(name);

/** A single letter, or a syllable still being put together, which leaves a bare consonant or vowel. */
export const isUnfinished = (name: string) => name.length < 2 || /[ㄱ-ㅎㅏ-ㅣ]/.test(name);
