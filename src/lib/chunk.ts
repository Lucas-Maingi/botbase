/**
 * Split text into ~chunkSize character chunks with `overlap` characters of
 * trailing context carried into the next chunk. Splits on paragraph
 * boundaries first, then sentences, then hard character cuts as a last
 * resort, so chunks stay semantically coherent.
 */
export function chunkText(text: string, chunkSize = 1000, overlap = 200): string[] {
  const clean = text.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (clean.length === 0) return [];
  if (clean.length <= chunkSize) return [clean];

  // Break the document into paragraph-level units, hard-splitting any unit
  // that is itself larger than a chunk.
  const units: string[] = [];
  for (const paragraph of clean.split(/\n{2,}|\n(?=[#*-])/)) {
    const p = paragraph.trim();
    if (!p) continue;
    if (p.length <= chunkSize) {
      units.push(p);
      continue;
    }
    // Paragraph too big — split by sentence.
    let current = '';
    for (const sentence of p.split(/(?<=[.!?])\s+/)) {
      if (current.length + sentence.length + 1 > chunkSize && current) {
        units.push(current.trim());
        current = '';
      }
      // Pathological sentence longer than a whole chunk — hard cut.
      if (sentence.length > chunkSize) {
        for (let i = 0; i < sentence.length; i += chunkSize) {
          units.push(sentence.slice(i, i + chunkSize));
        }
        continue;
      }
      current = current ? `${current} ${sentence}` : sentence;
    }
    if (current.trim()) units.push(current.trim());
  }

  // Pack units into chunks, seeding each new chunk with the tail of the
  // previous one for overlap.
  const chunks: string[] = [];
  let current = '';
  for (const unit of units) {
    if (current.length + unit.length + 1 > chunkSize && current) {
      chunks.push(current.trim());
      const tail = current.slice(-overlap);
      // Start the overlap at a word boundary.
      const wordStart = tail.indexOf(' ');
      current = wordStart === -1 ? tail : tail.slice(wordStart + 1);
    }
    current = current ? `${current}\n${unit}` : unit;
  }
  if (current.trim()) chunks.push(current.trim());

  // Discard fragments too small to be useful retrieval context.
  return chunks.filter((c) => c.length >= 50);
}
