import { readFile } from "node:fs/promises";
import { argv } from "node:process";
import { anthropic, voyage, supabase, EMBED_MODEL } from "./lib/clients.js";
import { recursiveSplit } from "./lib/chunk.js";

const SKIP_CONTEXT = process.env.SKIP_CONTEXT === "1";

const CONTEXT_PROMPT = (
  chunk: string,
) => `Here is the chunk we want to situate within the whole document
<chunk>
${chunk}
</chunk>
Please give a short succinct context to situate this chunk within the overall document for the purposes of improving search retrieval of the chunk. Answer only with the succinct context and nothing else.`;

async function situate(document: string, chunk: string): Promise<string> {
  const res = await anthropic.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 200,
    system: [
      {
        type: "text",
        text: `<document>\n${document}\n</document>`,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [{ role: "user", content: CONTEXT_PROMPT(chunk) }],
  });
  const block = res.content[0];
  return block.type === "text" ? block.text.trim() : "";
}

async function embedBatch(texts: string[]): Promise<number[][]> {
  const res = await voyage.embed({
    input: texts,
    model: EMBED_MODEL,
    inputType: "document",
    outputDimension: 1024,
  });
  return res.data!.map((d) => d.embedding!);
}

async function main() {
  const path = argv[2] ?? "data/sample.md";
  const source = path.split("/").pop()!;
  const text = await readFile(path, "utf-8");

  console.log(`Loaded ${text.length} chars from ${source}`);
  const chunks = recursiveSplit(text, 800, 100);
  console.log(`Split into ${chunks.length} chunks`);

  const enriched: { content: string; contextual: string }[] = [];
  for (const c of chunks) {
    const ctx = SKIP_CONTEXT ? "" : await situate(text, c.content);
    enriched.push({
      content: c.content,
      contextual: ctx ? `${ctx}\n\n${c.content}` : c.content,
    });
    if (!SKIP_CONTEXT) console.log(`  chunk ${c.index} situated`);
  }

  const BATCH = 100;
  for (let i = 0; i < enriched.length; i += BATCH) {
    const slice = enriched.slice(i, i + BATCH);
    const embeddings = await embedBatch(slice.map((s) => s.contextual));
    const rows = slice.map((s, j) => ({
      content: s.content,
      metadata: {
        source,
        chunk_index: i + j,
        contextualized: !!s.contextual,
      },
      embedding: embeddings[j],
    }));
    const { error } = await supabase.from("documents").insert(rows);
    if (error) throw error;
    console.log(
      `  inserted ${rows.length} (${i + slice.length}/${enriched.length})`,
    );
  }

  console.log("Ingestion complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
