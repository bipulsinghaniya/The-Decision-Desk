export function createSSEParser(onEvent, onComment) {
  let buffer = "";
  const MAX_BUFFER_SIZE = 256 * 1024;

  function parseFrame(frame) {
    let event = "message";
    let id = "";
    const dataLines = [];
    let hasComment = false;

    for (const line of frame.split(/\r?\n/)) {
      if (line.startsWith(":")) {
        hasComment = true;
        continue;
      }

      const separator = line.indexOf(":");
      const field = separator === -1 ? line : line.slice(0, separator);
      let value = separator === -1 ? "" : line.slice(separator + 1);

      if (value.startsWith(" ")) {
        value = value.slice(1);
      }

      if (field === "event") {
        event = value;
      } else if (field === "id") {
        id = value;
      } else if (field === "data") {
        dataLines.push(value);
      }
    }

    if (dataLines.length === 0) {
      if (hasComment) {
        onComment?.();
      }
      return;
    }

    onEvent({
      event,
      id,
      data: dataLines.join("\n"),
    });
  }

  return function pushChunk(chunk) {
    buffer += chunk;

    let match;
    while ((match = /\r?\n\r?\n/.exec(buffer))) {
      const frame = buffer.slice(0, match.index);

      if (frame.length > MAX_BUFFER_SIZE) {
        throw new Error("SSE frame exceeds size limit");
      }

      buffer = buffer.slice(match.index + match[0].length);
      parseFrame(frame);
    }

    if (buffer.length > MAX_BUFFER_SIZE) {
      throw new Error("SSE buffer exceeds size limit");
    }
  };
}
