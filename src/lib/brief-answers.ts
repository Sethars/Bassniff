import type { Brief } from "./models";

export function hasBriefAnswers(brief: Brief) {
  return brief.questions.every((_, index) => Boolean(brief.answers?.[index]?.trim()));
}
