import { ScreenFrame } from "./ScreenFrame";
import type { StageKey } from "@/lib/model/dashboard";

/** A screen with no data yet: one card and nothing else. */
export function EmptyScreen({ stage = "all", title }: { stage?: StageKey | "all"; title: string }) {
  return (
    <ScreenFrame stage={stage} title={title} answer="" source="">
      <div className="si-k-card">
        <p className="si-t-body" style={{ margin: 0 }}>
          Your Schbang team is capturing this data. It shows here after the next refresh.
        </p>
      </div>
    </ScreenFrame>
  );
}
