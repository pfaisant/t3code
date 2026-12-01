import { expect, it } from "vite-plus/test";

import { messageToChatText, messageToRichText } from "./messageCopyFormats";

const REPLY = [
  "## Summary",
  "",
  "The **build** passed, _two_ tests were ~~flaky~~ fixed. Run `vp test` again.",
  "",
  "- First point",
  "- Second point with [the docs](https://example.com/docs)",
  "   1. Nested step",
  "",
  "> A quoted line",
  "",
  "```ts",
  "const answer = 42;",
  "```",
  "",
  "| Name | Amount |",
  "| ---- | -----: |",
  "| Ada  | 1,200  |",
].join("\n");

it("writes a reply as chat apps format it", () => {
  expect(messageToChatText(REPLY)).toBe(
    [
      "*Summary*",
      "",
      "The *build* passed, _two_ tests were ~flaky~ fixed. Run `vp test` again.",
      "",
      "- First point",
      "- Second point with the docs (https://example.com/docs)",
      "   1. Nested step",
      "",
      "> A quoted line",
      "",
      "```",
      "const answer = 42;",
      "```",
      "",
      "```",
      "Name  Amount",
      "----  ------",
      "Ada    1,200",
      "```",
    ].join("\n"),
  );
});

it("keeps only links a recipient can open", () => {
  expect(messageToChatText("See [notes](/home/me/notes.md) and <https://t3.codes>.")).toBe(
    "See notes and https://t3.codes.",
  );
});

it("writes formatted HTML for mail with readable text as the plain flavor", () => {
  const { text, html } = messageToRichText(REPLY);
  expect(text).toBe(messageToChatText(REPLY));
  const body = new DOMParser().parseFromString(html, "text/html").body;

  expect(body.querySelector("h2")?.textContent).toBe("Summary");
  expect(body.querySelector("strong")?.textContent).toBe("build");
  expect(body.querySelector("a")?.getAttribute("href")).toBe("https://example.com/docs");
  expect(body.querySelector("ol li")?.textContent).toBe("Nested step");
  // Inline styles survive mail clients that drop stylesheets.
  expect(body.querySelector("pre")?.getAttribute("style")).toContain("font-family:monospace");
  expect(body.querySelector("table")?.getAttribute("style")).toContain("border-collapse");
  expect(body.querySelector("[class]")).toBeNull();
});
