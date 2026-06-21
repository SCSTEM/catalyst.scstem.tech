import { createLazyFileRoute } from "@tanstack/react-router";

import { GlowingText } from "@/components/GlowingText";
import { ParrotProfileCard } from "@/components/parrots/ParrotProfileCard";
import { VaporwaveCanvas } from "@/components/parrots/VaporwaveCanvas";
import { useParrotEmojis } from "@/hooks/queries";

export const Route = createLazyFileRoute("/_authed/reactions_/parrots")({
  component: RouteComponent,
});

function RouteComponent() {
  const { data: parrots } = useParrotEmojis();

  const visibleParrots = (parrots ?? [])
    .filter((p) => p.count > 0)
    .sort((a, b) => b.count - a.count);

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
