export function emitProgress(config, type, data = {}) {
  try {
    const callback = config?.configurable?.onProgress;
    if (typeof callback === "function") {
      callback(type, data);
    }
  } catch (error) {
    console.error("[Graph Progress] Event failed:", error?.name || "UnknownError");
  }
}
