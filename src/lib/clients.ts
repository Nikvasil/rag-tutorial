import "dotenv/config";
import { createRequire } from "node:module";
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";

// voyageai@0.2.1 ships a broken ESM build (extensionless `../api` imports
// fail under Node ESM resolution). Load the CJS build instead.
const { VoyageAIClient } = createRequire(import.meta.url)("voyageai") as typeof import("voyageai");

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

export const anthropic = new Anthropic({
  apiKey: required("ANTHROPIC_API_KEY"),
});

export const voyage = new VoyageAIClient({
  apiKey: required("VOYAGE_API_KEY"),
});

export const supabase = createClient(
  required("SUPABASE_URL"),
  required("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false } },
);

export const EMBED_MODEL = "voyage-3-large";
export const EMBED_DIMS = 1024;
export const CHAT_MODEL = "claude-sonnet-4-6";
