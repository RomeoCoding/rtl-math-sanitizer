/**
 * Backend connection points — BOTH functions are mocks that echo their input
 * after a short delay. Wire your real endpoints where the TODOs sit.
 */

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** "Humanize Text" — rewrite LLM prose to sound natural. */
export async function humanizeText(text: string): Promise<string> {
  // TODO: Inject your backend API call here, e.g.:
  //   const res = await fetch("https://your-api.example.com/humanize", {
  //     method: "POST",
  //     headers: { "Content-Type": "application/json" },
  //     body: JSON.stringify({ text }),
  //   });
  //   if (!res.ok) throw new Error(`humanize failed: ${res.status}`);
  //   return (await res.json()).humanized;
  await delay(1200); // simulate network latency for the loading state
  return text;
}

/** "Math Steps: More" — ask an LLM to elaborate intermediate derivation steps. */
export async function elaborateMathSteps(text: string): Promise<string> {
  // TODO: Inject your backend API call here, e.g.:
  //   const res = await fetch("https://your-api.example.com/elaborate-steps", {
  //     method: "POST",
  //     headers: { "Content-Type": "application/json" },
  //     body: JSON.stringify({ markdown: text }),
  //   });
  //   if (!res.ok) throw new Error(`elaborate failed: ${res.status}`);
  //   return (await res.json()).markdown;
  await delay(1200);
  return text;
}
