import { ParrotProfileCard } from "@client/components/parrots/ParrotProfileCard";
import { VaporwaveCanvas } from "@client/components/parrots/VaporwaveCanvas";
import { GlowingText } from "@client/components/ui/GlowingText";
import { useParrotEmojis } from "@client/hooks/queries";
import { createLazyFileRoute } from "@tanstack/react-router";

export const Route = createLazyFileRoute("/_authed/reactions_/parrots")({
  component: RouteComponent,
});

function RouteComponent() {
  const { data: parrots } = useParrotEmojis();

  const visibleParrots = (parrots ?? [])
    .filter((p) => p.count > 0)
    .toSorted((a, b) => b.count - a.count);

  return (
    <>
      <VaporwaveCanvas />
      <div className="mx-auto flex flex-col gap-6 px-2 py-4 md:max-w-2xl md:py-8">
        <GlowingText text="Parrots" className="text-parrot mx-auto text-4xl" />
        {visibleParrots.map((p) => (
          <ParrotProfileCard key={p.emoji} emoji={p.emoji} />
        ))}
      </div>
    </>
  );
}
