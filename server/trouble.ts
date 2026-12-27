/** An error whose words are for the reader. The message of any other error stays in the log, as it may hold anything. */
export class Trouble extends Error {}
export const wordsOf = (error: unknown, otherwise: string) => (error instanceof Trouble ? error.message : otherwise)
