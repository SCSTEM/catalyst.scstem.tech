import { Tooltip, TooltipContent, TooltipTrigger } from "@client/components/ui/primitives/tooltip";
import { useSlackCustomEmojis } from "@client/hooks/queries";
import { resolveEmojiUnicode } from "@client/lib/emoji";

type EmojiProps = {
  name: string;
  hideTooltip?: boolean;
  size?: number;
};

export function Emoji({ name, hideTooltip = false, size = 24 }: EmojiProps) {
  const { data: emojiMap, isLoading } = useSlackCustomEmojis();
  const customUrl = emojiMap?.[name];
  const unicode = !customUrl ? resolveEmojiUnicode(name) : undefined;

  if (isLoading) {
    return null;
  }

  const element = customUrl ? (
    <img
      src={customUrl}
      alt={`:${name}:`}
      width={size}
      height={size}
      className="inline-block"
      loading="lazy"
    />
  ) : unicode ? (
    <span style={{ fontSize: size }}>{unicode}</span>
  ) : (
    <span className="bg-muted text-muted-foreground rounded px-1 text-sm">:{name}:</span>
  );

  if (hideTooltip) {
    return element;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{element}</TooltipTrigger>
      <TooltipContent>{`:${name}:`}</TooltipContent>
    </Tooltip>
  );
}
