import { chatMarkdownHast } from "@t3tools/shared/markdownPipeline";
import { toHtml } from "hast-util-to-html";

import { serializeTableElementForChat, serializeTableElementToHtml } from "./markdown-clipboard";

export interface MessageCopyPayload {
  /** Readable text: what a plain-text target (WhatsApp, Signal, SMS) shows. */
  readonly text: string;
  /** Formatted HTML for rich targets (Gmail, Outlook, Word, Teams). */
  readonly html: string;
}

// Only links a recipient can open; local file and app links paste as their text.
const SHAREABLE_HREF = /^(?:https?:|mailto:)/i;
const KEPT_ATTRIBUTES = new Set(["href", "src", "alt", "start", "colspan", "rowspan", "align"]);
const BLOCK_TAGS = new Set([
  "P",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "UL",
  "OL",
  "BLOCKQUOTE",
  "PRE",
  "TABLE",
  "HR",
  "DIV",
  "SECTION",
  "DETAILS",
]);
// Inline and theme-independent, as for copied tables: mail clients drop stylesheets.
const CODE_BLOCK_STYLE =
  "background:#f6f8fa;color:#1f2328;padding:8px 12px;border-radius:6px;font-family:monospace;white-space:pre-wrap";
const INLINE_CODE_STYLE = "background:#f6f8fa;color:#1f2328;padding:0 3px;font-family:monospace";

function renderMessage(markdown: string, lineBreaks: boolean): HTMLElement {
  const html = toHtml(chatMarkdownHast(markdown, lineBreaks));
  return new DOMParser().parseFromString(html, "text/html").body;
}

function cleanForMail(root: HTMLElement): void {
  for (const table of root.querySelectorAll("table")) {
    const styled = new DOMParser().parseFromString(serializeTableElementToHtml(table), "text/html")
      .body.firstElementChild;
    if (styled) table.replaceWith(styled);
  }
  for (const link of root.querySelectorAll("a")) {
    const href = link.getAttribute("href") ?? "";
    if (!SHAREABLE_HREF.test(href)) link.replaceWith(...link.childNodes);
  }
  for (const image of root.querySelectorAll("img")) {
    const src = image.getAttribute("src") ?? "";
    if (!/^https?:/i.test(src)) image.replaceWith(image.getAttribute("alt") ?? "");
  }
  for (const element of root.querySelectorAll("*")) {
    if (element.closest("table[style]")) continue;
    // attributes is live: removing one while iterating it would skip the next.
    for (const name of Array.from(element.attributes, (attribute) => attribute.name)) {
      if (!KEPT_ATTRIBUTES.has(name)) element.removeAttribute(name);
    }
    if (element.tagName === "PRE") element.setAttribute("style", CODE_BLOCK_STYLE);
    if (element.tagName === "CODE" && element.parentElement?.tagName !== "PRE") {
      element.setAttribute("style", INLINE_CODE_STYLE);
    }
  }
}

/** Wraps text in a chat-app marker, which only formats when it hugs the words. */
function wrap(content: string, marker: string): string {
  const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(content);
  if (!match || !match[2]) return content;
  return `${match[1]}${marker}${match[2]}${marker}${match[3]}`;
}

function inlineText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").replace(/\s*\n\s*/g, " ");
  if (!(node instanceof Element)) return "";
  const inner = () => [...node.childNodes].map(inlineText).join("");
  switch (node.tagName) {
    case "STRONG":
    case "B":
      return wrap(inner(), "*");
    case "EM":
    case "I":
      return wrap(inner(), "_");
    case "DEL":
    case "S":
      return wrap(inner(), "~");
    case "CODE":
      return wrap(node.textContent ?? "", "`");
    case "BR":
      return "\n";
    case "IMG":
      return node.getAttribute("alt") ?? "";
    case "INPUT":
      return node.hasAttribute("checked") ? "☑ " : "☐ ";
    case "A": {
      const text = inner();
      const href = node.getAttribute("href") ?? "";
      if (!SHAREABLE_HREF.test(href) || text.trim() === href || text.trim() === "") return text;
      return `${text} (${href})`;
    }
    default:
      return inner();
  }
}

function listText(list: Element, depth: number): string[] {
  const ordered = list.tagName === "OL";
  let number = Number(list.getAttribute("start") ?? 1) || 1;
  const lines: string[] = [];
  for (const item of list.children) {
    if (item.tagName !== "LI") continue;
    const marker = ordered ? `${number++}. ` : "- ";
    const indent = "   ".repeat(depth);
    const body = blocksText(item, depth + 1)
      .split("\n")
      .filter((line, index, all) => line || (index > 0 && index < all.length - 1));
    const [first = "", ...rest] = body;
    lines.push(`${indent}${marker}${first.trimStart()}`);
    for (const line of rest) lines.push(line.startsWith(indent) ? line : `${indent}   ${line}`);
  }
  return lines;
}

function blockText(element: Element, depth: number): string {
  switch (element.tagName) {
    case "H1":
    case "H2":
    case "H3":
    case "H4":
    case "H5":
    case "H6":
      return wrap(inlineText(element).trim(), "*");
    case "UL":
    case "OL":
      return listText(element, depth).join("\n");
    case "BLOCKQUOTE":
      return blocksText(element, 0)
        .split("\n")
        .map((line) => (line ? `> ${line}` : ">"))
        .join("\n");
    case "PRE": {
      const code = (element.textContent ?? "").replace(/\n$/, "");
      return `\`\`\`\n${code}\n\`\`\``;
    }
    case "TABLE":
      return serializeTableElementForChat(element).text;
    case "HR":
      return "---";
    case "P":
      return inlineText(element).trim();
    default:
      return blocksText(element, depth);
  }
}

/** Joins a container's children: blocks on their own paragraphs, inline runs kept together. */
function blocksText(container: Element, depth: number): string {
  const parts: string[] = [];
  let inline = "";
  const flush = () => {
    if (inline.trim()) parts.push(inline.trim());
    inline = "";
  };
  for (const child of container.childNodes) {
    if (child instanceof Element && BLOCK_TAGS.has(child.tagName)) {
      flush();
      const text = blockText(child, depth);
      if (text) parts.push(text);
    } else {
      inline += inlineText(child);
    }
  }
  flush();
  // List items stay on consecutive lines; other blocks are separated by a blank line.
  return parts.join(depth > 0 ? "\n" : "\n\n").replace(/\n{3,}/g, "\n\n");
}

/**
 * A message as chat apps format it: *bold*, _italic_, ~strike~, `code`, fenced code blocks,
 * "- " and "1. " lists and "> " quotes, as WhatsApp, Signal and Slack read them. Tables become
 * space-aligned code blocks (the table menu's Copy for chat apps); links show their address.
 */
export function messageToChatText(markdown: string, lineBreaks = false): string {
  return blocksText(renderMessage(markdown, lineBreaks), 0).trim();
}

/** A message as formatted HTML for mail and documents, with chat-app text as its plain flavor. */
export function messageToRichText(markdown: string, lineBreaks = false): MessageCopyPayload {
  const root = renderMessage(markdown, lineBreaks);
  const text = blocksText(root, 0).trim();
  cleanForMail(root);
  return { text, html: `<meta charset="utf-8">${root.innerHTML}` };
}
