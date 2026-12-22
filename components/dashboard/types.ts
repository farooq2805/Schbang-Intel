import type { Dashboard, Item } from "@/lib/model/dashboard";

export type ScreenKey = "overview" | "content" | "ads" | "shelf" | "ai" | "seo" | "comp" | "infl" | "web" | "plan" | "locked";

/** Options a screen can pass to `go()` to land on another screen with a filter preselected. */
export interface GoOpts {
  brand?: string; // brand name (Item.brand / BrandRef.b) to preselect
  compBrand?: string; // competitor brand name to preselect on the Competitors screen
}

/** Copy for a "Connect to unlock" screen. */
export interface LockedInfo {
  key: string;
  title: string;
  what: string;
  src: string;
}

export interface ScreenProps {
  d: Dashboard;
  go: (k: ScreenKey, opts?: GoOpts) => void;
  open: (item: Item) => void;
  /**
   * The options the last `go()` passed (if any). Use them as the initial value
   * of your filter state: `useState(props.initial?.brand ?? "all")`. The Shell
   * remounts the screen on every navigation, so the initial value is applied
   * each time.
   */
  initial?: GoOpts;
  /** Only set for the Locked screen: which locked feature to describe. */
  lock?: LockedInfo;
}
