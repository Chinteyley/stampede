import { Suspense } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import { WarRoom } from "@/components/WarRoom";

async function Room({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <WarRoom runId={id as Id<"runs">} />;
}

export default function RunPage(props: PageProps<"/run/[id]">) {
  return (
    <Suspense fallback={<div className="p-8 font-mono text-sm text-ink-3">connecting…</div>}>
      <Room params={props.params} />
    </Suspense>
  );
}
