export function GlowingText({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      <span className="absolute blur-md">{text}</span>
      <div>{text}</div>
    </div>
  );
}
