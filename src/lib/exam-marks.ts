/** What the server stores for a paper: marks for one correct answer, to 2 decimals and never under 0.25. */
export function marksPerQuestion(totalMarks: number, questionCount: number): number {
  if (!(totalMarks > 0) || questionCount < 1) return 1;
  return Math.max(0.25, Number((totalMarks / questionCount).toFixed(2)));
}

/** The total learners will see, which can differ from the one typed when it does not divide evenly. */
export function savedTotalMarks(totalMarks: number, questionCount: number): number {
  return Math.round(marksPerQuestion(totalMarks, questionCount) * questionCount * 100) / 100;
}
