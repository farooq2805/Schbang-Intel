"use client";

/**
 * Icons and logos for the dashboard.
 *
 * - `SectionIcon`: a lucide icon (ISC) at the system's sizes, aria-hidden.
 *   Pass a semantic `name` (see SECTION_ICONS) or any lucide component as `icon`.
 * - `PlatformLogo`: the mark of a platform a data point came from (shelf,
 *   AI engines, ad and social networks). Real marks come from simple-icons
 *   (CC0, generated into ./platform-icons.ts); platforms simple-icons does not
 *   carry render as a monogram badge in the platform colour (`kind: "monogram"`
 *   in PLATFORMS). Never a hot-linked image.
 * - `BrandMark`: a tracked brand's logo by brand id, name or short name,
 *   resolved from the dashboard's `client.roster` through `BrandRosterProvider`
 *   (mounted by Shell). Falls back to an initials badge when there is no logo,
 *   so a winner slot is never blank.
 */
import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import {
  Award,
  Bot,
  Braces,
  ChartColumn,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CircleX,
  Clock,
  Code,
  Compass,
  Crown,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  Gauge,
  Globe,
  Image as ImageIcon,
  Images,
  Info,
  Layers,
  Lightbulb,
  Link2,
  ListOrdered,
  Lock,
  Megaphone,
  MessageSquare,
  Package,
  Rocket,
  Search,
  Shield,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Star,
  Store,
  Swords,
  Tag,
  Target,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Trophy,
  Truck,
  Users,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { BrandIdentity } from "@/lib/model/dashboard";
import { MARKS } from "./platform-icons";

// ---------- section icons (lucide) ----------

/** Semantic names for the icons screens use, so the same idea gets the same glyph everywhere. */
export const SECTION_ICONS = {
  // stance
  defend: ShieldCheck,
  shield: Shield,
  attack: Swords,
  target: Target,
  win: Trophy,
  leader: Crown,
  award: Award,
  flag: Flag,
  risk: TriangleAlert,
  alert: CircleAlert,
  good: CircleCheck,
  bad: CircleX,
  up: TrendingUp,
  down: TrendingDown,
  idea: Lightbulb,
  move: Rocket,
  fast: Zap,
  info: Info,
  help: CircleHelp,
  // channels / screens
  content: Images,
  image: ImageIcon,
  ads: Megaphone,
  shelf: ShoppingCart,
  ecom: ShoppingBag,
  store: Store,
  product: Package,
  delivery: Truck,
  price: Tag,
  rating: Star,
  ai: Bot,
  spark: Sparkles,
  seo: Search,
  search: Search,
  rank: ListOrdered,
  chart: ChartColumn,
  web: Globe,
  creators: Users,
  chat: MessageSquare,
  attention: Eye,
  discover: Compass,
  // website audit
  schema: Braces,
  code: Code,
  technical: Wrench,
  onpage: FileText,
  offpage: Link2,
  speed: Gauge,
  mobile: Smartphone,
  secure: Lock,
  layers: Layers,
  time: Clock,
  external: ExternalLink,
} as const satisfies Record<string, LucideIcon>;

export type SectionIconName = keyof typeof SECTION_ICONS;

/** Allowed icon sizes: 14 (inline with 12-13px text), 16 (body), 20 (card heads), 24 (section heads). */
export type IconSize = 14 | 16 | 20 | 24;

export function SectionIcon({
  name,
  icon,
  size = 16,
  color = "currentColor",
  strokeWidth,
  style,
}: {
  name?: SectionIconName;
  icon?: LucideIcon;
  size?: IconSize;
  color?: string;
  strokeWidth?: number;
  style?: CSSProperties;
}) {
  const Icon = icon ?? (name ? SECTION_ICONS[name] : Info);
  return (
    <Icon
      aria-hidden="true"
      focusable="false"
      size={size}
      color={color}
      strokeWidth={strokeWidth ?? (size >= 20 ? 1.75 : 2)}
      style={{ flex: "none", display: "inline-block", verticalAlign: "middle", ...style }}
    />
  );
}

/** A tinted square holding a SectionIcon: the card-head marker. */
export function IconTile({
  name,
  icon,
  size = 32,
  bg = "#F2F1ED",
  color = "#0B0A0B",
  style,
}: {
  name?: SectionIconName;
  icon?: LucideIcon;
  size?: 24 | 28 | 32 | 40;
  bg?: string;
  color?: string;
  style?: CSSProperties;
}) {
  const inner: IconSize = size >= 40 ? 20 : size >= 32 ? 16 : 14;
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: 8,
        background: bg,
        color,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "none",
        ...style,
      }}
    >
      <SectionIcon name={name} icon={icon} size={inner} />
    </span>
  );
}

// ---------- platform logos ----------

type PlatformDef =
  | { kind: "mark"; label: string; mark: string; color?: string }
  | { kind: "monogram"; label: string; text: string; bg: string; fg: string };

/**
 * Every platform the data names. `mark` = real simple-icons path;
 * `monogram` = simple-icons has no mark (trademark removals or never added),
 * so a lettered badge in the platform colour stands in.
 */
export const PLATFORMS: Record<string, PlatformDef> = {
  // quick commerce and marketplaces
  blinkit: { kind: "monogram", label: "Blinkit", text: "b", bg: "#F8CB46", fg: "#0C831F" },
  zepto: { kind: "monogram", label: "Zepto", text: "Z", bg: "#5A189A", fg: "#FFFFFF" },
  instamart: { kind: "monogram", label: "Instamart", text: "IM", bg: "#FC8019", fg: "#FFFFFF" },
  swiggy: { kind: "mark", label: "Swiggy Instamart", mark: "swiggy" },
  bigbasket: { kind: "mark", label: "BigBasket", mark: "bigbasket", color: "#84C225" },
  amazon: { kind: "monogram", label: "Amazon", text: "a", bg: "#131921", fg: "#FF9900" },
  flipkart: { kind: "monogram", label: "Flipkart", text: "F", bg: "#2874F0", fg: "#FFE11B" },
  // AI engines
  chatgpt: { kind: "monogram", label: "ChatGPT", text: "GPT", bg: "#0B0A0B", fg: "#FFFFFF" },
  openai: { kind: "monogram", label: "OpenAI", text: "AI", bg: "#0B0A0B", fg: "#FFFFFF" },
  perplexity: { kind: "mark", label: "Perplexity", mark: "perplexity" },
  gemini: { kind: "mark", label: "Gemini", mark: "googlegemini" },
  claude: { kind: "mark", label: "Claude", mark: "claude" },
  deepseek: { kind: "mark", label: "DeepSeek", mark: "deepseek" },
  copilot: { kind: "monogram", label: "Microsoft Copilot", text: "Co", bg: "#0078D4", fg: "#FFFFFF" },
  // ad and social networks
  meta: { kind: "mark", label: "Meta", mark: "meta" },
  facebook: { kind: "mark", label: "Facebook", mark: "facebook" },
  instagram: { kind: "mark", label: "Instagram", mark: "instagram" },
  threads: { kind: "mark", label: "Threads", mark: "threads" },
  whatsapp: { kind: "mark", label: "WhatsApp", mark: "whatsapp" },
  messenger: { kind: "mark", label: "Messenger", mark: "messenger" },
  audience_network: { kind: "monogram", label: "Audience Network", text: "AN", bg: "#0467DF", fg: "#FFFFFF" },
  google: { kind: "mark", label: "Google", mark: "google" },
  googleads: { kind: "mark", label: "Google Ads", mark: "googleads" },
  search: { kind: "mark", label: "Google Search", mark: "google" },
  shopping: { kind: "monogram", label: "Google Shopping", text: "S", bg: "#4285F4", fg: "#FFFFFF" },
  youtube: { kind: "mark", label: "YouTube", mark: "youtube" },
  reddit: { kind: "mark", label: "Reddit", mark: "reddit" },
  shopify: { kind: "mark", label: "Shopify", mark: "shopify" },
};

/** Maps the labels the data uses ("BlinkIt", "Swiggy", "Google Gemini", "YOUTUBE", "Audience_Network") to a PLATFORMS id. */
export function platformId(raw: string): string | null {
  const k = raw.trim().toLowerCase().replace(/[\s.-]+/g, "_");
  const ALIAS: Record<string, string> = {
    blink_it: "blinkit",
    swiggy_instamart: "swiggy",
    big_basket: "bigbasket",
    amazon_in: "amazon",
    google_gemini: "gemini",
    microsoft_copilot: "copilot",
    github_copilot: "copilot",
    chat_gpt: "chatgpt",
    google_search: "search",
    google_shopping: "shopping",
    google_ads: "googleads",
  };
  const id = ALIAS[k] ?? k;
  return id in PLATFORMS ? id : null;
}

/** Real mark or monogram for a platform. Unknown ids render a neutral initial badge. */
export function PlatformLogo({
  id,
  size = 20,
  title,
  style,
}: {
  id: string; // PLATFORMS id or any data label platformId() understands
  size?: number;
  /** Accessible name; default is the platform label. Pass "" to hide from assistive tech (when a visible label sits next to it). */
  title?: string;
  style?: CSSProperties;
}) {
  const pid = platformId(id);
  const def = pid ? PLATFORMS[pid] : undefined;
  const label = title ?? def?.label ?? id;
  const a11y = label ? { role: "img" as const, "aria-label": label } : { "aria-hidden": true as const };
  if (def?.kind === "mark") {
    const m = MARKS[def.mark];
    if (m) {
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} {...a11y} style={{ flex: "none", display: "inline-block", verticalAlign: "middle", ...style }}>
          <path d={m.path} fill={def.color ?? m.hex} />
        </svg>
      );
    }
  }
  const mono = def?.kind === "monogram" ? def : { text: (id.trim()[0] ?? "?").toUpperCase(), bg: "#ECECEC", fg: "#0B0A0B" };
  return (
    <span
      {...a11y}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background: mono.bg,
        color: mono.fg,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: Math.max(8, Math.round(size * (mono.text.length > 2 ? 0.36 : mono.text.length > 1 ? 0.42 : 0.58))),
        fontWeight: 700,
        lineHeight: 1,
        letterSpacing: mono.text.length > 1 ? "-0.02em" : 0,
        flex: "none",
        verticalAlign: "middle",
        ...style,
      }}
    >
      {mono.text}
    </span>
  );
}

// ---------- brand logos ----------

const RosterContext = createContext<BrandIdentity[]>([]);

/** Mount once (Shell does) with `d.client.roster`. */
export function BrandRosterProvider({ roster, children }: { roster: BrandIdentity[]; children: ReactNode }) {
  return <RosterContext.Provider value={roster}>{children}</RosterContext.Provider>;
}

/** Find a tracked brand by id, name or short name (case-insensitive). */
export function useBrand(key: string | null | undefined): BrandIdentity | null {
  const roster = useContext(RosterContext);
  if (!key) return null;
  const k = key.trim().toLowerCase();
  return roster.find((b) => b.id.toLowerCase() === k || b.name.toLowerCase() === k || b.short.toLowerCase() === k) ?? null;
}

/**
 * A tracked brand's round logo (same look as ui.tsx BrandLogo). `brandId`
 * may be the brand id, name or short name. No logo on file -> initials badge,
 * so a winner slot never renders blank. Unknown brand -> nothing.
 */
export function BrandMark({
  brandId,
  size = 22,
  alt,
  style,
}: {
  brandId: string | null | undefined;
  size?: number;
  /** Default "" (decorative, a visible name sits next to it). Pass the brand name when the logo stands alone. */
  alt?: string;
  style?: CSSProperties;
}) {
  const b = useBrand(brandId);
  if (!b) return null;
  const box: CSSProperties = { width: size, height: size, borderRadius: "50%", border: "1px solid #ECECEC", flex: "none", ...style };
  if (b.logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={b.logo} alt={alt ?? ""} width={size} height={size} style={{ ...box, objectFit: "cover" }} />;
  }
  const ini = b.short
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      style={{
        ...box,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#F2F1ED",
        color: "#0B0A0B",
        fontSize: Math.max(8, Math.round(size * 0.4)),
        fontWeight: 700,
      }}
    >
      {ini}
    </span>
  );
}
