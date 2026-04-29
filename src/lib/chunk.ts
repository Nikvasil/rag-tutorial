export interface Chunk {
  index: number;
  content: string;
}

const SEPARATORS = ["\n\n", "\n", ". ", " ", ""];

export function recursiveSplit(
  text: string,
  chunkSize = 800,
  chunkOverlap = 100,
): Chunk[] {
  const splits = recurse(text, SEPARATORS, chunkSize);

  const merged: string[] = [];
  let buf = "";
  for (const s of splits) {
    if ((buf + s).length <= chunkSize) {
      buf += s;
    } else {
      if (buf) merged.push(buf);
      buf = buf.slice(Math.max(0, buf.length - chunkOverlap)) + s;
    }
  }
  if (buf) merged.push(buf);

  return merged
    .map((content, index) => ({ index, content: content.trim() }))
    .filter((c) => c.content.length > 0);
}

function recurse(text: string, seps: string[], size: number): string[] {
  if (text.length <= size) return [text];
  const [sep, ...rest] = seps;
  const parts = sep
    ? text.split(sep)
    : (text.match(new RegExp(`.{1,${size}}`, "g")) ?? [text]);
  const out: string[] = [];
  for (const p of parts) {
    const piece = sep ? p + sep : p;
    if (piece.length <= size) out.push(piece);
    else out.push(...recurse(piece, rest, size));
  }
  return out;
}
