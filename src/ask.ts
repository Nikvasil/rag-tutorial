import { argv } from "node:process";
import {
  anthropic,
  voyage,
  supabase,
  EMBED_MODEL,
  CHAT_MODEL,
} from "./lib/clients.js";

interface Hit {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  similarity: number;
}

async function embedQuery(query: string): Promise<number[]> {
  const res = await voyage.embed({
    input: [query],
    model: EMBED_MODEL,
    inputType: "query",
    outputDimension: 1024,
  });
  return res.data![0].embedding!;
}

async function retrieve(query: string, k = 5): Promise<Hit[]> {
  const queryEmbedding = await embedQuery(query);
  const { data, error } = await supabase.rpc("match_documents", {
    query_embedding: queryEmbedding,
    match_count: k,
    filter: {},
  });
  if (error) throw error;
  return data as Hit[];
}

function buildContext(hits: Hit[]): string {
  return hits
    .map(
      (h, i) =>
        `<doc id="${i + 1}" source="${h.metadata.source}" chunk="${h.metadata.chunk_index}" score="${h.similarity.toFixed(3)}">
${h.content}
</doc>`,
    )
    .join("\n");
}

const SYSTEM = `You are a helpful support assistant for ACME Cloud.
Answer the user's question using ONLY the provided <context> documents.
- Cite each fact with the document id like [1], [2]. Cite at the end of the sentence the fact appears in.
- If the documents do not answer the question, reply exactly: "I don't have that information in the knowledge base."
- Do not invent product features, prices, or policies that are not in the context.
- Keep answers concise and direct.`;

async function ask(question: string) {
  const hits = await retrieve(question, 5);
  const context = buildContext(hits);

  const res = await anthropic.messages.create({
    model: CHAT_MODEL,
    max_tokens: 1024,
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `<context>\n${context}\n</context>\n\nQuestion: ${question}`,
      },
    ],
  });

  const text = res.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("");

  console.log("\n=== ANSWER ===\n");
  console.log(text);
  console.log("\n=== SOURCES ===");
  hits.forEach((h, i) => {
    const preview = h.content.slice(0, 80).replace(/\s+/g, " ");
    console.log(`[${i + 1}] (sim=${h.similarity.toFixed(3)}) ${preview}…`);
  });
}

const question = argv.slice(2).join(" ") || "How do I get a refund?";
ask(question).catch((err) => {
  console.error(err);
  process.exit(1);
});
