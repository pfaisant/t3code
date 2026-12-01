import { T, useGT } from "gt-react";
import { memo, useRef } from "react";
import { CheckIcon, CopyIcon, type LucideIcon } from "lucide-react";
import { Button } from "../ui/button";
import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";
import { messageToChatText, messageToRichText } from "~/messageCopyFormats";
import {
  ANCHORED_COPY_TOAST_TIMEOUT_MS,
  showAnchoredCopyErrorToast,
} from "../ui/anchoredCopyToast";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

type MessageCopyFormat = "markdown" | "rich" | "chat";

/** An assistant message's copy menu: its Markdown source, formatted for mail, or for chat apps. */
export const MessageCopyMenu = memo(function MessageCopyMenu({
  text,
  lineBreaks = false,
}: {
  text: string;
  lineBreaks?: boolean;
}) {
  const gt = useGT();
  const ref = useRef<HTMLButtonElement>(null);
  const { copyToClipboard, isCopied } = useCopyToClipboard<MessageCopyFormat>({
    onError: (error: Error) => showAnchoredCopyErrorToast(ref, error),
    timeout: ANCHORED_COPY_TOAST_TIMEOUT_MS,
  });
  const label = isCopied ? gt("Copied") : gt("Copy message");

  const copyRichText = () => {
    const { text: plain, html } = messageToRichText(text, lineBreaks);
    // Mail and documents paste the HTML; anything else gets the chat-app text, not Markdown.
    copyToClipboard(plain, "rich", { "text/html": html }, { requireHtml: true });
  };

  return (
    <Menu>
      <SharedTooltipTrigger
        render={
          <MenuTrigger
            render={
              <Button aria-label={label} ref={ref} type="button" size="xs" variant="ghost-muted" />
            }
          />
        }
        label={label}
      >
        {isCopied ? <CheckIcon className="size-3 text-primary" /> : <CopyIcon className="size-3" />}
      </SharedTooltipTrigger>
      <MenuPopup align="start">
        <MenuItem onClick={() => copyToClipboard(text, "markdown")}>
          <T>Copy as Markdown</T>
        </MenuItem>
        <MenuItem onClick={copyRichText}>
          <T>Copy as rich text</T>
        </MenuItem>
        <MenuItem onClick={() => copyToClipboard(messageToChatText(text, lineBreaks), "chat")}>
          <T>Copy for chat apps</T>
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
});

export const MessageCopyButton = memo(function MessageCopyButton({
  text,
  label: labelProp,
  icon: Icon = CopyIcon,
  extraFlavors,
  size = "xs",
  variant = "outline",
  className,
}: {
  text: string;
  label?: string;
  icon?: LucideIcon;
  extraFlavors?: Readonly<Record<string, string>>;
  size?: "xs" | "icon-xs";
  variant?: "outline" | "ghost";
  className?: string;
}) {
  const gt = useGT();
  const label = labelProp ?? gt("Copy message");
  const ref = useRef<HTMLButtonElement>(null);
  const { copyToClipboard, isCopied } = useCopyToClipboard<void>({
    onError: (error: Error) => showAnchoredCopyErrorToast(ref, error),
    timeout: ANCHORED_COPY_TOAST_TIMEOUT_MS,
    ...(extraFlavors ? { extraFlavors } : {}),
  });

  return (
    <SharedTooltipTrigger
      render={
        <Button
          aria-label={label}
          disabled={isCopied}
          onClick={() => copyToClipboard(text)}
          ref={ref}
          type="button"
          size={size}
          variant={variant === "ghost" ? "ghost-muted" : variant}
          className={className}
        />
      }
      label={
        <>
          <p>{label}</p>
        </>
      }
    >
      {isCopied ? <CheckIcon className="size-3 text-primary" /> : <Icon className="size-3" />}
    </SharedTooltipTrigger>
  );
});
