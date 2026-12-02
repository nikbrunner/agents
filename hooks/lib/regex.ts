// Escapes the syntax characters, the only ones a u-flag regex accepts escaped. RegExp.escape needs
// Node 24, and Pi runs the checks on the Node a repo pins.
export const escape = (text: string): string => text.replace(/[\^$\\.*+?()[\]{}|/]/g, "\\$&");
