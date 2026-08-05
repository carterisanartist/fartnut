import { Agent, CursorAgentError } from "@cursor/sdk";
import { buildChaosPrompt, type Idea } from "./prompt.ts";

const API_BASE = (process.env.CHAOS_API_BASE || "https://fartnut.com").replace(/\/$/, "");
const REPO_URL = process.env.CHAOS_REPO_URL || "https://github.com/carterisanartist/fartnut";
const MIN_VOTES = Number(process.env.CHAOS_MIN_VOTES || 3);
const MODEL = process.env.CHAOS_MODEL || "composer-2.5";
const API_KEY = process.env.CURSOR_API_KEY;

async function main() {
  if (!API_KEY) {
    console.error("CURSOR_API_KEY is required");
    process.exit(1);
  }

  const ideas = await fetchIdeas();
  if (!ideas.length) {
    console.log("No open ideas — skipping cloud agent run.");
    return;
  }

  const top = ideas[0];
  if (!top || top.votes < MIN_VOTES) {
    console.log(
      `Top idea has ${top?.votes ?? 0} votes (need ${MIN_VOTES}) — skipping to save cost.`
    );
    return;
  }

  const prompt = buildChaosPrompt(ideas, REPO_URL);
  console.log(`Launching cloud agent for ${ideas.length} ideas. Top: #${top.id} (${top.votes} votes)`);

  await using agent = await Agent.create({
    apiKey: API_KEY,
    model: { id: MODEL },
    cloud: {
      repos: [{ url: REPO_URL, startingRef: "main" }],
      autoCreatePR: true,
      skipReviewerRequest: true,
    },
  });

  console.log(`agentId=${agent.agentId}`);
  const run = await agent.send(prompt);
  console.log(`runId=${run.id}`);

  const result = await run.wait();
  if (result.status === "error") {
    console.error(`Cloud agent run failed: ${result.id}`);
    process.exit(2);
  }

  console.log(`Cloud agent finished: ${result.status}`);
  console.log(result.result || "");
}

async function fetchIdeas(): Promise<Idea[]> {
  const res = await fetch(`${API_BASE}/api/ideas?status=open&limit=100`);
  if (!res.ok) {
    throw new Error(`Failed to fetch ideas: ${res.status}`);
  }
  const data = (await res.json()) as { ideas?: Idea[] };
  return data.ideas || [];
}

main().catch((err) => {
  if (err instanceof CursorAgentError) {
    console.error(
      `startup failed: ${err.message}, retryable=${err.isRetryable}`
    );
    process.exit(1);
  }
  console.error(err);
  process.exit(1);
});
