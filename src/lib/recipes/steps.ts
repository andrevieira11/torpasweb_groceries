/** How many steps a recipe keeps, and how long one may be (editor, actions and importer agree). */
export const MAX_STEPS = 40;
export const MAX_STEP_LENGTH = 500;

/** "1.", "2)", "3:", "Step 4:", "Passo 5 -", "6 - ", "7️⃣", "-", "•" at the start of a pasted line. */
const LEAD = [
  /^(?:step|passo)\s*\d{1,2}\s*[.):\-–—]?\s*/i,
  /^\d{1,2}\s*[.):]\s*/,
  /^\d{1,2}\s+[-–—]\s+/,
  /^\d️?⃣\s*/,
  /^[-•*·–—]\s+/,
];

/** One step: on one line, no pasted numbering, at most MAX_STEP_LENGTH characters. "" if nothing is left. */
function cleanStep(raw: string): string {
  let s = raw.replace(/\s+/g, " ").trim();
  for (const re of LEAD) {
    const cut = s.replace(re, "");
    if (cut !== s) {
      s = cut.trim();
      break;
    }
  }
  return s.slice(0, MAX_STEP_LENGTH).trim();
}

/** Steps from anywhere (the editor, the importer) → clean steps: empties dropped, at most MAX_STEPS. */
export function cleanSteps(steps: readonly string[]): string[] {
  return steps.map(cleanStep).filter(Boolean).slice(0, MAX_STEPS);
}

/**
 * The editor's text box → steps. One step per line; the numbers and bullets people paste along are
 * dropped, because the recipe page numbers the steps itself.
 */
export function parseSteps(text: string): string[] {
  return cleanSteps(text.split(/\r?\n/));
}

/** Steps → the editor's text box (one per line). */
export function stepsText(steps: readonly string[]): string {
  return steps.join("\n");
}
