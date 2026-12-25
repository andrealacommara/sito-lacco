import type { Session } from "@supabase/supabase-js";
import type {
  InstagramAccountTag,
  InstagramDemographics,
  InstagramAccountEngagement,
  InstagramGrowthPoint,
  InstagramPost,
  InstagramRelationships,
  InstagramSnapshotResponse,
  InstagramStatsResponse,
  InstagramVelocity,
} from "@/types/api";
import type { Insight, InsightTone } from "@/lib/instagramAnalytics";
import type { EngagementTier } from "@/lib/instagramAnalytics";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Button,
  Checkbox,
  CheckboxContent,
  CheckboxControl,
  CheckboxIndicator,
  Chip,
  Dropdown,
  Spinner,
} from "@heroui/react";
import clsx from "clsx";

import AdminSelect from "@/components/admin/adminSelect";
import { InlineNotice, useNotice } from "@/components/admin/inlineNotice";
import { EF_BASE } from "@/lib/supabase";
import {
  GrowthChart,
  ReachChart,
  FlowChart,
  ChronoEngagementChart,
  TypeBreakdownChart,
  VelocityChart,
  TenureHistogram,
  UnfollowTimelineChart,
  AvgBarChart,
  OnlineFollowersChart,
  CadenceChart,
} from "@/components/admin/instagramCharts";
import {
  bucketOf,
  mediaTypeLabel,
  engagementRate,
  engagementRateOnReach,
  viralitySignals,
  typeBreakdown,
  extractHashtags,
  engagementByDay,
  engagementByBucket,
  onlineFollowersByBucket,
  bestSlot,
  churnRate,
  unfollowerTenure,
  avgTenure,
  tenureHistogram,
  periodComparison,
  buildInsights,
  buildAdvicePayload,
  postLifecycle,
  engagementTiers,
  postingCadence,
  toCsv,
  download,
} from "@/lib/instagramAnalytics";
import LikesIcon from "@/assets/icons/likes.svg?react";
import CommentsIcon from "@/assets/icons/comments.svg?react";
import SavesIcon from "@/assets/icons/saves.svg?react";
import SharesIcon from "@/assets/icons/shares.svg?react";
import ReachIcon from "@/assets/icons/reach.svg?react";
import ViewsIcon from "@/assets/icons/views.svg?react";
import RefreshIcon from "@/assets/icons/refresh.svg?react";

type SubTab = "dashboard" | "follower" | "contenuti";
type ContentTab = "generale" | "post" | "reel" | "storie";

const PAGE_SIZE_OPTIONS = [15, 30, 50, 100];

// Tag manuali per classificare i profili "Non ti ricambiano". Instagram non
// espone il conteggio follower di account terzi via API, quindi la categoria
// (persona / VIP / pagina) la assegni a mano e serve a filtrare la lista.
const TAG_OPTIONS: { key: InstagramAccountTag; label: string }[] = [
  { key: "persona", label: "Persona" },
  { key: "vip", label: "VIP" },
  { key: "pagina", label: "Pagina" },
];

// Colore del trigger del select quando un tag è assegnato (distinzione a colpo
// d'occhio): verde = persona, giallo = VIP, blu = pagina.
const TAG_TRIGGER_CLASS: Record<InstagramAccountTag, string> = {
  persona: "border-success bg-success-soft text-success font-semibold",
  vip: "border-warning bg-warning-soft text-warning font-semibold",
  pagina: "border-primary bg-primary-soft text-primary font-semibold",
};

const dateFmt = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("it-IT") : "–";

const pct = (n: number | null) => (n == null ? "–" : `${n.toFixed(1)}%`);

export default function InstagramSection({ session }: { session: Session }) {
  const [subTab, setSubTab] = useState<SubTab>("dashboard");
  const [stats, setStats] = useState<InstagramStatsResponse | null>(null);

  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const { notice, notify, clearNotice } = useNotice();
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [tags, setTags] = useState<Record<string, InstagramAccountTag>>({});
  const [overrides, setOverrides] = useState<Set<string>>(new Set());
  const [unavailable, setUnavailable] = useState<Set<string>>(new Set());

  useEffect(() => {
    // Sincronizza le spunte "tolto" con la verità del server a ogni fetch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMarked(new Set(stats?.markedUnfollowed ?? []));
  }, [stats?.markedUnfollowed]);

  useEffect(() => {
    // Idem per le correzioni manuali "ora mi segue".
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOverrides(new Set(stats?.relationships?.overrides ?? []));
  }, [stats?.relationships?.overrides]);

  useEffect(() => {
    // Idem per gli account segnati "non disponibile".
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUnavailable(new Set(stats?.unavailableAccounts ?? []));
  }, [stats?.unavailableAccounts]);

  useEffect(() => {
    // Idem per i tag manuali (username → persona/vip/pagina).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTags(stats?.tags ?? {});
  }, [stats?.tags]);

  const setTag = useCallback(
    async (username: string, tag: InstagramAccountTag | null) => {
      clearNotice();
      const prevTag = tags[username] ?? null;

      setTags((prev) => {
        const next = { ...prev };

        if (tag) next[username] = tag;
        else delete next[username];

        return next;
      });
      try {
        const res = await fetch(`${EF_BASE}/admin-instagram-tag`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ username, tag }),
        });
        const data = (await res.json()) as { ok?: boolean };

        if (!data.ok) throw new Error();
      } catch {
        notify(
          "follower",
          "danger",
          `Tag di @${username} non salvato, riprova`,
        );
        setTags((prev) => {
          const next = { ...prev };

          if (prevTag) next[username] = prevTag;
          else delete next[username];

          return next;
        });
      }
    },
    [session.access_token, tags, notify, clearNotice],
  );

  const toggleMark = useCallback(
    async (username: string, value: boolean) => {
      clearNotice();
      setMarked((prev) => {
        const next = new Set(prev);

        if (value) next.add(username);
        else next.delete(username);

        return next;
      });
      try {
        const res = await fetch(`${EF_BASE}/admin-instagram-mark`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ username, marked: value }),
        });
        const data = (await res.json()) as { ok?: boolean };

        if (!data.ok) throw new Error();
      } catch {
        notify(
          "follower",
          "danger",
          `Spunta di @${username} non salvata, riprova`,
        );
        setMarked((prev) => {
          const next = new Set(prev);

          if (value) next.delete(username);
          else next.add(username);

          return next;
        });
      }
    },
    [session.access_token, notify, clearNotice],
  );

  // "Ora mi segue": correzione manuale del buco tra due export. La Graph API non
  // espone la lista follower, quindi fino al prossimo export completo nessuno può
  // sapere che quel profilo ha ricominciato a seguirti. Il prossimo export
  // completo azzera l'override e torna a essere la fonte di verità.
  const toggleOverride = useCallback(
    async (username: string, value: boolean) => {
      clearNotice();
      setOverrides((prev) => {
        const next = new Set(prev);

        if (value) next.add(username);
        else next.delete(username);

        return next;
      });
      try {
        const res = await fetch(`${EF_BASE}/admin-instagram-mark`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            username,
            override: value ? "follows_you" : null,
          }),
        });
        const data = (await res.json()) as { ok?: boolean };

        if (!data.ok) throw new Error();
      } catch {
        notify(
          "follower",
          "danger",
          `Correzione di @${username} non salvata, riprova`,
        );
        setOverrides((prev) => {
          const next = new Set(prev);

          if (value) next.delete(username);
          else next.add(username);

          return next;
        });
      }
    },
    [session.access_token, notify, clearNotice],
  );

  // "Non disponibile": account disattivato o eliminato ("Pagina non disponibile"
  // su Instagram). Esce da unfollower, fedeltà e churn. Serve a mano per chi non
  // seguivi: per gli altri lo rileva già il server (spariti da entrambe le liste).
  const toggleUnavailable = useCallback(
    async (username: string, value: boolean) => {
      clearNotice();
      const flip = (on: boolean) =>
        setUnavailable((prev) => {
          const next = new Set(prev);

          if (on) next.add(username);
          else next.delete(username);

          return next;
        });

      flip(value);
      try {
        const res = await fetch(`${EF_BASE}/admin-instagram-mark`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ username, unavailable: value }),
        });
        const data = (await res.json()) as { ok?: boolean };

        if (!data.ok) throw new Error();
      } catch {
        notify(
          "follower",
          "danger",
          `Modifica di @${username} non salvata, riprova`,
        );
        flip(!value);
      }
    },
    [session.access_token, notify, clearNotice],
  );

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch(`${EF_BASE}/admin-instagram-stats`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = (await res.json()) as InstagramStatsResponse;

      setStats(data);
    } catch {
      notify("load", "danger", "Errore nel caricamento delle statistiche");
    }
  }, [session.access_token, notify]);

  useEffect(() => {
    // Fetch-on-mount standard; fetchStats è stabile (useCallback).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchStats();
  }, [fetchStats]);

  const handleManualSnapshot = async () => {
    setSnapshotLoading(true);
    clearNotice();
    try {
      const res = await fetch(`${EF_BASE}/admin-instagram-snapshot`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = (await res.json()) as InstagramSnapshotResponse;

      if (data.ok) {
        notify(
          "snapshot",
          "success",
          `Dati aggiornati · ${data.followers ?? "–"} follower`,
        );
        fetchStats();
      } else {
        notify(
          "snapshot",
          "danger",
          data.error ?? "Aggiornamento non riuscito",
        );
      }
    } catch {
      notify("snapshot", "danger", "Errore di rete");
    } finally {
      setSnapshotLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Salvataggi dalle liste follower: la riga toccata può essere già fuori
          schermo, quindi il messaggio segue lo scroll. Altezza zero: quando
          compare non sposta la lista. */}
      <div className="pointer-events-none sticky top-4 z-40 -mb-6 flex h-0 justify-center md:top-28">
        <InlineNotice
          at="follower"
          className="h-fit rounded-xl border border-danger/40 bg-background px-4 py-2 shadow-lg"
          notice={notice}
        />
      </div>
      {/* Sub-tab bar */}
      <div className="flex gap-1 sm:gap-2 justify-center">
        {(
          [
            ["dashboard", "Dashboard"],
            ["follower", "Follower"],
            ["contenuti", "Contenuti"],
          ] as [SubTab, string][]
        ).map(([key, label]) => (
          <Button
            key={key}
            className="min-w-0 rounded-xl font-semibold px-2.5 sm:px-4"
            size="sm"
            variant={subTab === key ? "danger" : "outline"}
            onPress={() => setSubTab(key)}
          >
            <span className="truncate">{label}</span>
          </Button>
        ))}
      </div>

      <InlineNotice at="load" className="text-center" notice={notice} />

      {subTab === "dashboard" && (
        <DashboardView
          accessToken={session.access_token}
          snapshotLoading={snapshotLoading}
          snapshotNotice={
            <InlineNotice
              at="snapshot"
              className="text-right"
              notice={notice}
            />
          }
          stats={stats}
          onSnapshot={handleManualSnapshot}
        />
      )}

      {subTab === "follower" && (
        <FollowerView
          marked={marked}
          overrides={overrides}
          stats={stats}
          tags={tags}
          unavailable={unavailable}
          onSetTag={setTag}
          onToggleMark={toggleMark}
          onToggleOverride={toggleOverride}
          onToggleUnavailable={toggleUnavailable}
        />
      )}

      {subTab === "contenuti" && <ContenutiView stats={stats} />}
    </div>
  );
}

// ── Stat card ─────────────────────────────────────────────────────────────────

const STAT_TEXT: Record<string, string> = {
  success: "text-success",
  danger: "text-danger",
  default: "text-default-700",
  primary: "text-primary",
};

function StatCard({
  label,
  value,
  color = "default",
  hint,
}: {
  label: string;
  value: number | string | null | undefined;
  color?: "success" | "danger" | "default" | "primary";
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-default-100 bg-default-50 p-3 flex flex-col gap-1">
      <span className="text-xs text-default-400 uppercase tracking-wide">
        {label}
      </span>
      <span className={`text-2xl font-bold ${STAT_TEXT[color]}`}>
        {value ?? "–"}
      </span>
      {hint && (
        <span className="text-[10px] text-default-400 leading-tight">
          {hint}
        </span>
      )}
    </div>
  );
}

function SectionCard({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-default-100 bg-default-50 p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {action}
      </div>
      {children}
      {note && <p className="text-xs text-default-400 mt-2">{note}</p>}
    </div>
  );
}

// ── Confronto periodi ─────────────────────────────────────────────────────────

const COMPARE_WINDOWS: [number, string][] = [
  [7, "7 giorni"],
  [30, "30 giorni"],
];

function DeltaChip({ pct }: { pct: number | null }) {
  if (pct == null) {
    return <span className="text-[10px] text-default-300">—</span>;
  }
  const up = pct >= 0;

  return (
    <span
      className={`text-[10px] font-semibold ${up ? "text-success" : "text-danger"}`}
    >
      {up ? "▲" : "▼"} {Math.abs(Math.round(pct))}%
    </span>
  );
}

function ComparisonCards({
  posts,
  growth,
}: {
  posts: InstagramPost[];
  growth: InstagramGrowthPoint[];
}) {
  const [windowDays, setWindowDays] = useState(7);
  const nonStory = useMemo(
    () => posts.filter((p) => p.mediaType !== "STORY"),
    [posts],
  );
  const metrics = useMemo(
    () => periodComparison(nonStory, growth, windowDays),
    [nonStory, growth, windowDays],
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-semibold">
          Confronto col periodo precedente
        </h3>
      </div>
      <div className="flex gap-1 justify-center">
        {COMPARE_WINDOWS.map(([days, label]) => (
          <Button
            key={days}
            className="min-w-0 rounded-xl font-semibold px-2.5 sm:px-4"
            size="sm"
            variant={windowDays === days ? "danger" : "outline"}
            onPress={() => setWindowDays(days)}
          >
            <span className="truncate">{label}</span>
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {metrics.map((m) => (
          <div
            key={m.key}
            className="rounded-xl border border-default-100 bg-default-50 p-3 flex flex-col gap-1"
          >
            <span className="text-xs text-default-400 uppercase tracking-wide">
              {m.label}
            </span>
            <span className="text-2xl font-bold text-default-700">
              {m.current == null
                ? "–"
                : `${m.signed && m.current > 0 ? "+" : ""}${m.current}${m.unit}`}
            </span>
            <DeltaChip pct={m.deltaPct} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Consigli automatici ───────────────────────────────────────────────────────

const INSIGHT_TONE: Record<InsightTone, { cls: string; icon: string }> = {
  good: { cls: "text-success", icon: "✓" },
  warn: { cls: "text-danger", icon: "!" },
  tip: { cls: "text-primary", icon: "→" },
};

function InsightsPanel({
  insights,
  loading,
  isAi,
  onRegenerate,
}: {
  insights: Insight[];
  loading?: boolean;
  isAi?: boolean;
  onRegenerate?: () => void;
}) {
  if (!loading && insights.length === 0) return null;

  return (
    <SectionCard
      action={
        onRegenerate ? (
          <Button
            className="rounded-lg"
            isDisabled={loading}
            size="sm"
            variant="ghost"
            onPress={onRegenerate}
          >
            <span className="inline-flex items-center gap-1.5">
              <RefreshIcon aria-hidden className="w-3.5 h-3.5" />
              Rigenera
            </span>
          </Button>
        ) : undefined
      }
      note={
        isAi
          ? "Generati dall'AI sui tuoi dati. Indicazioni, non regole assolute."
          : "Sintesi automatica dai tuoi dati. Indicazioni, non regole assolute."
      }
      title="Consigli"
    >
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-default-500">
          <Spinner size="sm" />
          Genero i consigli…
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {insights.map((it, i) => {
            const tone = INSIGHT_TONE[it.tone];

            return (
              <div key={i} className="flex items-start gap-2 text-sm">
                <span
                  className={`shrink-0 w-5 h-5 rounded-full bg-default-100 flex items-center justify-center text-xs font-bold ${tone.cls}`}
                >
                  {tone.icon}
                </span>
                <span className="text-default-600 leading-snug">{it.text}</span>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}

// ── Ciclo di vita post ────────────────────────────────────────────────────────

function LifecycleList({
  velocity,
  posts,
}: {
  velocity: InstagramVelocity[];
  posts: InstagramPost[];
}) {
  const rows = useMemo(
    () =>
      velocity
        .map((v) => ({
          id: v.id,
          post: posts.find((p) => p.id === v.id),
          lc: postLifecycle(v.series),
        }))
        .filter((r) => r.lc != null),
    [velocity, posts],
  );

  if (rows.length === 0) return null;

  return (
    <SectionCard
      note="Stato dei post recenti dalla loro serie storica: 'in crescita' = l'ultimo rilevamento è ancora salito, 'plateau' = ormai fermo. 'picco rilN' = il rilevamento (snapshot giornaliero) in cui il post ha toccato il massimo engagement."
      title="Ciclo di vita dei post"
    >
      <div className="flex flex-col">
        {rows.map((r) => (
          <div
            key={r.id}
            className="flex items-center gap-3 py-2.5 px-2 border-b border-default-100 text-sm last:border-b-0"
          >
            <Chip
              color={r.lc!.status === "growing" ? "success" : "default"}
              size="sm"
              variant="soft"
            >
              {r.lc!.status === "growing" ? "In crescita" : "Plateau"}
            </Chip>
            <span className="flex-1 min-w-0 truncate text-default-600">
              {r.post
                ? `${mediaTypeLabel(r.post.mediaType)} · ${dateFmt(r.post.postedAt)}`
                : r.id}
            </span>
            <span className="text-xs text-default-400 shrink-0">
              picco ril{(r.lc!.daysToPeak ?? 0) + 1} · {r.lc!.latestEngagement}{" "}
              eng.
            </span>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────────────

// Engagement a livello account da Meta (best-effort). Si popola solo dai
// prossimi snapshot dopo il deploy: prima di allora mostra l'empty-state.
function AccountEngagementSection({
  engagement,
  reach28,
}: {
  engagement: InstagramAccountEngagement | null | undefined;
  reach28: number | null | undefined;
}) {
  const hasData =
    reach28 != null ||
    (engagement != null && Object.values(engagement).some((v) => v != null));

  return (
    <SectionCard title="Engagement generale (account)">
      {hasData ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard
            color="primary"
            hint="like + commenti + salvataggi + condivisioni"
            label="Interazioni totali"
            value={engagement?.totalInteractions ?? undefined}
          />
          <StatCard
            color="default"
            hint="account unici che hanno interagito"
            label="Account coinvolti"
            value={engagement?.accountsEngaged ?? undefined}
          />
          <StatCard
            color="default"
            hint="reach rolling 28 giorni"
            label="Reach 28gg"
            value={reach28 ?? undefined}
          />
          <StatCard
            color="default"
            hint="visite al profilo"
            label="Visite profilo"
            value={engagement?.profileViews ?? undefined}
          />
          <StatCard
            color="default"
            hint="tap sui link in bio"
            label="Tap sui link"
            value={engagement?.profileLinksTaps ?? undefined}
          />
          <StatCard
            color="default"
            hint="visualizzazioni dei contenuti"
            label="Visualizzazioni"
            value={engagement?.views ?? undefined}
          />
        </div>
      ) : (
        <p className="text-default-400 text-sm py-6 text-center">
          Verrà popolato ai prossimi snapshot.
        </p>
      )}
    </SectionCard>
  );
}

function DashboardView({
  stats,
  onSnapshot,
  snapshotLoading,
  snapshotNotice,
  accessToken,
}: {
  stats: InstagramStatsResponse | null;
  onSnapshot: () => void;
  snapshotLoading: boolean;
  snapshotNotice: React.ReactNode;
  accessToken: string;
}) {
  const delta = stats?.delta7d;

  // Ultimi post/reel in ordine cronologico decrescente (storie escluse).
  const recentPosts = useMemo(
    () =>
      [...(stats?.posts ?? [])]
        .filter((p) => p.mediaType !== "STORY" && p.postedAt)
        .sort(
          (a, b) =>
            new Date(b.postedAt!).getTime() - new Date(a.postedAt!).getTime(),
        )
        .slice(0, 12),
    [stats?.posts],
  );

  // Classifica Top/Flop sui post mostrati, come in Dettaglio contenuti.
  const recentTiers = useMemo(
    () => engagementTiers(recentPosts),
    [recentPosts],
  );

  // Consigli generati dall'AI (Gemini, via edge function). I consigli
  // rule-based di buildInsights restano come fallback se l'API fallisce, per non
  // lasciare il pannello vuoto. Il payload sintetico riusa le derivazioni note.
  const advicePayload = useMemo(
    () =>
      stats
        ? buildAdvicePayload({
            posts: stats.posts ?? [],
            followers: stats.followers,
            growth: stats.growth ?? [],
            unfollowersLast30: stats.unfollowersLast30,
            delta7d: stats.delta7d,
          })
        : null,
    [stats],
  );
  const fallbackInsights = useMemo(
    () =>
      buildInsights({
        posts: stats?.posts ?? [],
        followers: stats?.followers,
        growth: stats?.growth ?? [],
        unfollowersLast30: stats?.unfollowersLast30,
        delta7d: stats?.delta7d,
      }),
    [stats],
  );

  const [aiInsights, setAiInsights] = useState<Insight[] | null>(null);
  const [adviceState, setAdviceState] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  const fetchAdvice = useCallback(async () => {
    if (!advicePayload || advicePayload.postsAnalysed === 0) {
      setAdviceState("ready");

      return;
    }
    setAdviceState("loading");
    try {
      const res = await fetch(`${EF_BASE}/admin-instagram-advice`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(advicePayload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        insights?: Insight[];
      };

      if (!res.ok || !data.ok || !Array.isArray(data.insights)) {
        throw new Error("advice non valida");
      }
      setAiInsights(data.insights);
      setAdviceState("ready");
    } catch {
      setAdviceState("error");
    }
  }, [accessToken, advicePayload]);

  useEffect(() => {
    // Genera i consigli AI quando arrivano (o cambiano) i dati.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchAdvice();
  }, [fetchAdvice]);

  const insights = aiInsights ?? fallbackInsights;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Panoramica</h3>
        <Button
          className="rounded-xl font-semibold"
          isDisabled={snapshotLoading}
          size="sm"
          variant="secondary"
          onPress={onSnapshot}
        >
          {snapshotLoading ? (
            <Spinner size="sm" />
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <RefreshIcon aria-hidden className="w-4 h-4" />
              Aggiorna
            </span>
          )}
        </Button>
      </div>
      {snapshotNotice}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard
          color="danger"
          label="Follower"
          value={stats?.followers ?? undefined}
        />
        <StatCard
          color={delta == null ? "default" : delta >= 0 ? "success" : "danger"}
          hint="variazione negli ultimi 7 giorni"
          label="Δ 7gg"
          value={delta == null ? undefined : delta > 0 ? `+${delta}` : delta}
        />
        <StatCard
          color="default"
          hint="profili che segui tu"
          label="Seguiti"
          value={stats?.follows ?? undefined}
        />
        <StatCard
          color="primary"
          hint="chi ti ha smesso di seguire (30gg)"
          label="Unfollower (30gg)"
          value={stats?.unfollowersLast30}
        />
      </div>

      <AccountEngagementSection
        engagement={stats?.accountEngagement}
        reach28={stats?.reach28}
      />

      {(stats?.growth?.length ?? 0) > 0 && (
        <ComparisonCards growth={stats!.growth!} posts={stats?.posts ?? []} />
      )}

      <InsightsPanel
        insights={insights}
        isAi={aiInsights != null}
        loading={adviceState === "loading"}
        onRegenerate={fetchAdvice}
      />

      {recentPosts.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold">Andamento ultimi post/reel</h3>
          <ChronoEngagementChart numbered data={recentPosts} />
          <div className="flex flex-col gap-2">
            {recentPosts.map((post, i) => (
              <div key={post.id ?? i} className="flex items-stretch gap-2">
                <span className="shrink-0 self-stretch flex w-7 items-center justify-center rounded-xl bg-default-100 text-xs font-semibold text-default-500">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <PostCard
                    followers={stats?.followers}
                    post={post}
                    tier={recentTiers.get(post.id)}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Metric icons ──────────────────────────────────────────────────────────────

type IconCmp = React.FC<React.SVGProps<SVGSVGElement>>;

function Metric({
  icon: Icon,
  value,
}: {
  icon: IconCmp;
  value: number | null;
}) {
  return (
    <span className="inline-flex items-center gap-1">
      <Icon aria-hidden className="w-4 h-4" />
      {value ?? "–"}
    </span>
  );
}

function PostThumb({ post }: { post: InstagramPost }) {
  const [broken, setBroken] = useState(false);
  const src = post.thumbnailUrl ?? post.mediaUrl;

  if (!src || broken) {
    return (
      <div className="w-14 h-14 shrink-0 rounded-lg bg-default-100 flex items-center justify-center text-default-300 text-lg">
        {bucketOf(post.mediaType) === "reel" ? "▶" : "▣"}
      </div>
    );
  }

  return (
    <img
      alt=""
      className="w-14 h-14 shrink-0 rounded-lg object-cover bg-default-100"
      loading="lazy"
      src={src}
      onError={() => setBroken(true)}
    />
  );
}

function PostCard({
  post,
  followers,
  tier,
}: {
  post: InstagramPost;
  followers: number | null | undefined;
  tier?: EngagementTier;
}) {
  const er = engagementRate(post, followers);
  const vir = viralitySignals(post, followers);

  return (
    <a
      className="flex items-center gap-3 py-2.5 px-3 rounded-xl border border-default-100 bg-default-50 text-sm hover:bg-default-100 transition-colors"
      href={post.permalink ?? "#"}
      rel="noreferrer"
      target="_blank"
    >
      <PostThumb post={post} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <Chip color="danger" size="sm" variant="soft">
            {mediaTypeLabel(post.mediaType)}
          </Chip>
          {tier && (
            <Chip
              color={tier === "top" ? "success" : "warning"}
              size="sm"
              title={
                tier === "top"
                  ? "Tra i migliori per engagement rate (interazioni sul reach)"
                  : "Tra i più bassi per engagement rate (interazioni sul reach)"
              }
              variant="soft"
            >
              {tier === "top" ? "Top" : "Flop"}
            </Chip>
          )}
          <span className="text-xs text-default-400">
            {dateFmt(post.postedAt)}
          </span>
        </div>
        <p className="font-medium truncate">
          {post.caption?.trim() || "(senza didascalia)"}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-default-500 mt-1">
          <Metric icon={LikesIcon} value={post.likes} />
          <Metric icon={CommentsIcon} value={post.comments} />
          <Metric icon={SavesIcon} value={post.saves} />
          <Metric icon={SharesIcon} value={post.shares} />
          <Metric icon={ReachIcon} value={post.reach} />
          <Metric icon={ViewsIcon} value={post.views} />
        </div>
      </div>
      <div className="hidden md:flex flex-col items-end gap-0.5 text-xs shrink-0 w-28">
        <span className="text-default-400">
          ER{" "}
          <span className="font-semibold text-foreground">
            {pct(er.onReach)}
          </span>
        </span>
        <span className="text-default-400">
          Salv.{" "}
          <span className="font-semibold text-foreground">
            {pct(vir.saveRate)}
          </span>
        </span>
        <span className="text-default-400">
          Reach{" "}
          <span className="font-semibold text-foreground">
            {pct(vir.reachEfficiency)}
          </span>
        </span>
      </div>
    </a>
  );
}

// ── Contenuti ─────────────────────────────────────────────────────────────────

function ContenutiView({ stats }: { stats: InstagramStatsResponse | null }) {
  const [tab, setTab] = useState<ContentTab>("generale");
  const allPosts = stats?.posts ?? [];

  const filtered = useMemo(() => {
    if (tab === "generale")
      return allPosts.filter((p) => p.mediaType !== "STORY");
    if (tab === "post")
      return allPosts.filter((p) => bucketOf(p.mediaType) === "post");
    if (tab === "reel")
      return allPosts.filter((p) => bucketOf(p.mediaType) === "reel");

    return allPosts.filter((p) => bucketOf(p.mediaType) === "story");
  }, [allPosts, tab]);

  if (allPosts.length === 0) {
    return (
      <p className="text-default-400 text-sm py-10 text-center">
        Nessun contenuto tracciato. Lancia uno snapshot dalla Dashboard.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-1 sm:gap-2 justify-center">
        {(
          [
            ["generale", "Generale"],
            ["post", "Post"],
            ["reel", "Reel"],
            ["storie", "Storie"],
          ] as [ContentTab, string][]
        ).map(([key, label]) => (
          <Button
            key={key}
            className="min-w-0 rounded-xl font-semibold px-2.5 sm:px-4"
            size="sm"
            variant={tab === key ? "danger" : "outline"}
            onPress={() => setTab(key)}
          >
            <span className="truncate">{label}</span>
          </Button>
        ))}
      </div>

      {tab === "storie" ? (
        <StoriesAnalytics posts={filtered} />
      ) : (
        <ContentAnalytics
          followers={stats?.followers}
          posts={filtered}
          showAggregate={tab === "generale"}
          stats={stats}
        />
      )}
    </div>
  );
}

function ContentAnalytics({
  posts,
  followers,
  showAggregate,
  stats,
}: {
  posts: InstagramPost[];
  followers: number | null | undefined;
  showAggregate: boolean;
  stats: InstagramStatsResponse | null;
}) {
  const [sortBy, setSortBy] = useState<"total" | "rate">("total");
  const types = useMemo(() => typeBreakdown(posts), [posts]);
  const tiers = useMemo(() => engagementTiers(posts), [posts]);
  // Classifica del dettaglio: per engagement totale grezzo, oppure per
  // engagement rate (eng/reach), la stessa metrica dei badge top/flop. I post
  // senza reach non hanno un rate confrontabile → in fondo.
  const ranked = useMemo(() => {
    if (sortBy === "total")
      return [...posts].sort((a, b) => b.engagement - a.engagement);

    return [...posts].sort((a, b) => {
      const ra = engagementRateOnReach(a);
      const rb = engagementRateOnReach(b);

      if (ra == null && rb == null) return b.engagement - a.engagement;
      if (ra == null) return 1;
      if (rb == null) return -1;

      return rb - ra;
    });
  }, [posts, sortBy]);
  const cadence = useMemo(() => postingCadence(posts), [posts]);
  const hashtags = useMemo(() => extractHashtags(posts).slice(0, 12), [posts]);
  const byDay = useMemo(() => engagementByDay(posts), [posts]);
  const byBucket = useMemo(() => engagementByBucket(posts), [posts]);
  const best = useMemo(() => bestSlot(posts), [posts]);
  // Derivazione leggera (6 bucket): niente useMemo, l'offset TZ è una lettura
  // impura che il compiler non può tracciare in un memo manuale.

  const tzOffset = new Date().getTimezoneOffset();
  const onlineByBucket = stats?.onlineFollowers
    ? onlineFollowersByBucket(stats.onlineFollowers, tzOffset)
    : null;

  if (posts.length === 0) {
    return (
      <p className="text-default-400 text-sm py-10 text-center">
        Nessun contenuto di questo tipo tracciato.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionCard
        note="Engagement = like + commenti + salvataggi + condivisioni. Colore per tipo di contenuto."
        title="Engagement cronologico"
      >
        <ChronoEngagementChart data={posts} />
      </SectionCard>

      {showAggregate && types.length > 1 && (
        <SectionCard title="Engagement medio per tipo">
          <TypeBreakdownChart data={types} />
        </SectionCard>
      )}

      {showAggregate && (
        <SectionCard
          note={
            cadence.declining
              ? "Post pubblicati per settimana. Attenzione: la cadenza delle ultime settimane è in calo."
              : "Post pubblicati per settimana (storie escluse). La costanza è il fattore numero uno per crescere."
          }
          title="Cadenza di pubblicazione"
        >
          <CadenceChart data={cadence.weeks} />
        </SectionCard>
      )}

      {showAggregate && (stats?.velocity?.length ?? 0) > 0 && (
        <SectionCard
          note="Accumulo di like+commenti+salvataggi rilevamento dopo rilevamento (ril = snapshot giornaliero, ril1 = primo rilevamento del post)."
          title="Velocity dell'engagement"
        >
          <VelocityChart data={stats!.velocity!} posts={posts} />
        </SectionCard>
      )}

      {showAggregate && (stats?.velocity?.length ?? 0) > 0 && (
        <LifecycleList posts={posts} velocity={stats!.velocity!} />
      )}

      <SectionCard
        note={
          showAggregate && onlineByBucket
            ? "Giorno/fascia = engagement medio dei tuoi post (campione limitato). Follower online = quando il tuo pubblico è attivo, dato Meta a livello account (ora locale)."
            : "Engagement medio · campione limitato ai post tracciati."
        }
        title="Quando pubblicare"
      >
        {best && (
          <p className="text-sm text-default-600 mb-3">
            Miglior momento:{" "}
            <strong className="text-foreground">
              {best.day} · {best.bucket}
            </strong>
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-default-400 mb-1">Per giorno</p>
            <AvgBarChart data={byDay} />
          </div>
          <div>
            <p className="text-xs text-default-400 mb-1">Per fascia oraria</p>
            <AvgBarChart color="#006FEE" data={byBucket} />
          </div>
        </div>
        {showAggregate && onlineByBucket && (
          <div className="mt-4">
            <p className="text-xs text-default-400 mb-1">
              Follower online per fascia (dato Meta · ora locale)
            </p>
            <OnlineFollowersChart data={onlineByBucket} />
          </div>
        )}
      </SectionCard>

      {hashtags.length > 0 && (
        <SectionCard
          note="Engagement medio dei post che usano ciascun hashtag."
          title="Hashtag più efficaci"
        >
          <div className="flex flex-wrap gap-2">
            {hashtags.map((h) => (
              <Chip key={h.tag} color="default" size="sm" variant="soft">
                {h.tag} · {h.avgEngagement}
              </Chip>
            ))}
          </div>
        </SectionCard>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">
            Engagement dei contenuti ({posts.length} totali)
          </h3>
        </div>
        <div className="flex gap-1 justify-center">
          {(
            [
              ["total", "Totale"],
              ["rate", "Normalizzato"],
            ] as ["total" | "rate", string][]
          ).map(([key, label]) => (
            <Button
              key={key}
              className="min-w-0 rounded-xl font-semibold px-2.5 sm:px-4"
              size="sm"
              variant={sortBy === key ? "danger" : "outline"}
              onPress={() => setSortBy(key)}
            >
              <span className="truncate">{label}</span>
            </Button>
          ))}
        </div>
        {ranked.map((p, i) => (
          <div key={p.id} className="flex items-stretch gap-2">
            <span className="shrink-0 self-stretch flex w-7 items-center justify-center rounded-xl bg-default-100 text-xs font-semibold text-default-500">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <PostCard followers={followers} post={p} tier={tiers.get(p.id)} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StoriesAnalytics({ posts }: { posts: InstagramPost[] }) {
  if (posts.length === 0) {
    return (
      <p className="text-default-400 text-sm py-10 text-center">
        Nessuna storia catturata. Le storie vengono lette solo se attive
        all&apos;ora dello snapshot (spariscono dopo 24h).
      </p>
    );
  }

  const num = (m: InstagramPost, k: string) => {
    const v = m.storyMetrics?.[k];

    return typeof v === "number" ? v : null;
  };

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Storie ({posts.length})</h3>
      <p className="text-[10px] text-default-400">
        Metriche storia: reach (account unici raggiunti) · risposte ·
        condivisioni · Σ interazioni totali · ↪ navigazione (tap avanti/indietro
        e uscite).
      </p>
      {posts.map((s) => (
        <a
          key={s.id}
          className="flex items-center gap-3 py-2.5 px-3 rounded-xl border border-default-100 bg-default-50 text-sm hover:bg-default-100 transition-colors"
          href={s.permalink ?? "#"}
          rel="noreferrer"
          target="_blank"
        >
          <PostThumb post={s} />
          <div className="flex-1 min-w-0">
            <span className="text-xs text-default-400">
              {dateFmt(s.postedAt)}
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-default-500 mt-1">
              <Metric icon={ReachIcon} value={num(s, "reach")} />
              <Metric icon={CommentsIcon} value={num(s, "replies")} />
              <Metric icon={SharesIcon} value={num(s, "shares")} />
              <span>Σ {num(s, "total_interactions") ?? "–"}</span>
              <span>↪ {num(s, "navigation") ?? "–"}</span>
            </div>
          </div>
        </a>
      ))}
    </div>
  );
}

// ── Demografica pubblico ──────────────────────────────────────────────────────

const AGE_ORDER = ["13-17", "18-24", "25-34", "35-44", "45-54", "55-64", "65+"];
const GENDER_LABEL: Record<string, string> = {
  F: "Donne",
  M: "Uomini",
  U: "Non spec.",
};

// Codice ISO paese → nome italiano (es. "IT" → "Italia"), fallback al codice.
const regionNames = (() => {
  try {
    return new Intl.DisplayNames(["it"], { type: "region" });
  } catch {
    return null;
  }
})();
const countryLabel = (code: string) => {
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
};

function sortedEntries(
  rec: Record<string, number> | undefined,
  opts: { order?: string[]; limit?: number; labelMap?: Record<string, string> },
): [string, number][] {
  if (!rec) return [];
  let entries = Object.entries(rec);

  if (opts.order) {
    entries.sort(
      (a, b) => opts.order!.indexOf(a[0]) - opts.order!.indexOf(b[0]),
    );
  } else {
    entries.sort((a, b) => b[1] - a[1]);
  }
  if (opts.limit) entries = entries.slice(0, opts.limit);
  if (opts.labelMap) {
    entries = entries.map(([k, v]) => [opts.labelMap![k] ?? k, v]);
  }

  return entries;
}

function BarList({ entries }: { entries: [string, number][] }) {
  const max = Math.max(1, ...entries.map(([, v]) => v));
  const total = entries.reduce((s, [, v]) => s + v, 0) || 1;

  return (
    <div className="flex flex-col gap-1.5">
      {entries.map(([label, v]) => (
        <div key={label} className="flex items-center gap-2 text-xs">
          <span className="w-24 shrink-0 truncate text-default-500">
            {label}
          </span>
          <div className="flex-1 h-3 rounded bg-default-100 overflow-hidden">
            <div
              className="h-full rounded bg-danger"
              style={{ width: `${(v / max) * 100}%` }}
            />
          </div>
          <span className="w-10 text-right text-default-400">
            {Math.round((v / total) * 100)}%
          </span>
        </div>
      ))}
    </div>
  );
}

function DemographicsSection({ demo }: { demo: InstagramDemographics }) {
  const blocks: [string, [string, number][]][] = [
    ["Età", sortedEntries(demo.age, { order: AGE_ORDER })],
    ["Genere", sortedEntries(demo.gender, { labelMap: GENDER_LABEL })],
    [
      "Paesi",
      sortedEntries(demo.country, { limit: 6 }).map(
        ([k, v]) => [countryLabel(k), v] as [string, number],
      ),
    ],
    ["Città", sortedEntries(demo.city, { limit: 6 })],
  ];
  const shown = blocks.filter(([, e]) => e.length > 0);

  if (shown.length === 0) return null;

  return (
    <SectionCard
      note="Demografica dei follower (ultimi 30 giorni, fonte Instagram). Percentuali sul totale rilevato."
      title="Pubblico"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
        {shown.map(([title, entries]) => (
          <div key={title}>
            <p className="text-xs font-medium text-default-600 mb-1.5">
              {title}
            </p>
            <BarList entries={entries} />
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

// ── Follower ──────────────────────────────────────────────────────────────────

function FollowerView({
  stats,
  marked,
  overrides,
  tags,
  unavailable,
  onToggleMark,
  onToggleOverride,
  onToggleUnavailable,
  onSetTag,
}: {
  stats: InstagramStatsResponse | null;
  marked: Set<string>;
  overrides: Set<string>;
  tags: Record<string, InstagramAccountTag>;
  unavailable: Set<string>;
  onToggleMark: (username: string, value: boolean) => void;
  onToggleOverride: (username: string, value: boolean) => void;
  onToggleUnavailable: (username: string, value: boolean) => void;
  onSetTag: (username: string, tag: InstagramAccountTag | null) => void;
}) {
  const [showExcluded, setShowExcluded] = useState(false);
  const allUnfollowers = useMemo(
    () => stats?.recentUnfollowers ?? [],
    [stats?.recentUnfollowers],
  );
  // Account non disponibili (disattivati/eliminati): rilevati dal server o
  // segnati a mano. Non sono unfollow veri, quindi restano fuori da lista,
  // fedeltà e download.
  const recentUnfollowers = useMemo(
    () =>
      allUnfollowers.filter((u) => !u.vanished && !unavailable.has(u.username)),
    [allUnfollowers, unavailable],
  );
  const excludedUnfollowers = allUnfollowers.filter(
    (u) => u.vanished || unavailable.has(u.username),
  );
  // Unfollower che segui ancora e non hai già tolto: gli unici su cui agire.
  const toUnfollow = new Set(
    recentUnfollowers
      .filter((u) => u.stillFollowing && !marked.has(u.username))
      .map((u) => u.username),
  ).size;
  const flow = stats?.flow ?? [];
  const changes = stats?.followingChanges;
  const relationships = stats?.relationships;
  const demo = stats?.demographics;
  const tenureDays = useMemo(
    () => unfollowerTenure(recentUnfollowers),
    [recentUnfollowers],
  );

  const followers = stats?.followers;
  const follows = stats?.follows;
  const delta = stats?.delta7d;
  const hasGrowth = (stats?.growth?.length ?? 0) > 0;
  const ratio =
    followers != null && follows ? (followers / follows).toFixed(2) : null;
  const churn = churnRate(stats?.unfollowersLast30, followers);
  const meanTenure = avgTenure(tenureDays);

  const exportJson = () =>
    download(
      "unfollowers.json",
      JSON.stringify(recentUnfollowers, null, 2),
      "application/json",
    );
  const exportCsv = () =>
    download(
      "unfollowers.csv",
      toCsv(
        recentUnfollowers.map((u) => ({
          username: u.username,
          seguiva_dal: u.since ?? "",
          rilevato_il: u.detectedAt,
        })),
      ),
      "text/csv;charset=utf-8",
    );

  return (
    <div className="flex flex-col gap-6">
      {/* Panoramica follower */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard
          color="danger"
          label="Follower"
          value={followers ?? undefined}
        />
        <StatCard
          color="default"
          hint="profili che segui tu"
          label="Seguiti"
          value={follows ?? undefined}
        />
        <StatCard
          color="default"
          hint="follower per ogni profilo che segui"
          label="Ratio"
          value={ratio ?? undefined}
        />
        <StatCard
          color={delta == null ? "default" : delta >= 0 ? "success" : "danger"}
          hint="variazione negli ultimi 7 giorni"
          label="Δ 7gg"
          value={delta == null ? undefined : delta > 0 ? `+${delta}` : delta}
        />
      </div>

      <SectionCard title="Crescita follower">
        {hasGrowth ? (
          <GrowthChart data={stats!.growth!} />
        ) : (
          <p className="text-default-400 text-sm py-10 text-center">
            Ancora nessuno snapshot. Il cron giornaliero popolerà il grafico,
            oppure lancia uno snapshot manuale dalla Dashboard.
          </p>
        )}
      </SectionCard>

      {hasGrowth && (
        <SectionCard
          note="Account unici raggiunti al giorno (fonte Instagram). Mostra se la distribuzione dei contenuti cresce a prescindere dai follower."
          title="Reach account nel tempo"
        >
          <ReachChart data={stats!.growth!} />
        </SectionCard>
      )}

      {flow.length > 0 && (
        <SectionCard
          note="Verde = nuovi follower, rosso = follower persi, giorno per giorno."
          title="Crescita scomposta"
        >
          <FlowChart data={flow} />
        </SectionCard>
      )}

      <div className="grid grid-cols-2 gap-3">
        <StatCard
          color={churn == null ? "default" : churn > 2 ? "danger" : "success"}
          hint="% di follower persi sul totale (30gg)"
          label="Churn 30gg"
          value={churn == null ? undefined : `${churn.toFixed(1)}%`}
        />
        <StatCard
          color="default"
          hint="da quanto ti seguivano, in media, gli unfollower (dall'inizio del follow, da export, al rilevamento dell'uscita)"
          label="Fedeltà media"
          value={meanTenure == null ? undefined : `${meanTenure} gg`}
        />
      </div>

      {demo ? (
        <DemographicsSection demo={demo} />
      ) : (
        <SectionCard title="Pubblico">
          <p className="text-default-400 text-sm py-4 text-center">
            Demografica non ancora disponibile. Verrà popolata al prossimo
            snapshot.
          </p>
        </SectionCard>
      )}

      {/* Gestione unfollower da export */}
      <div className="border-t border-default-100 pt-5 flex flex-col gap-5">
        <div>
          <h3 className="text-sm font-semibold">Chi ha smesso di seguirti</h3>
        </div>

        <p className="text-sm text-default-500 leading-relaxed">
          Gli unfollower arrivano in automatico dagli export di Meta su Dropbox:
          a ogni export completo il confronto parte da solo e la notifica arriva
          su Telegram.
        </p>

        {/* Card relazioni: sempre presente, non dipende dall'upload */}
        <RelationshipsCard
          marked={marked}
          overrides={overrides}
          relationships={relationships}
          serverMarked={stats?.markedUnfollowed}
          tags={tags}
          onSetTag={onSetTag}
          onToggle={onToggleMark}
          onToggleOverride={onToggleOverride}
        />

        {/* Studio storico (richiede ≥2 export) */}
        {changes &&
          (changes.stoppedFollowing.length > 0 ||
            changes.startedFollowing.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <UserList
                emptyLabel="Nessuno"
                title={`Ho smesso di seguire (${changes.stoppedFollowing.length})`}
                users={changes.stoppedFollowing}
              />
              <UserList
                emptyLabel="Nessuno"
                title={`Ho iniziato a seguire (${changes.startedFollowing.length})`}
                users={changes.startedFollowing}
              />
            </div>
          )}

        {flow.some((f) => f.lost > 0) && (
          <SectionCard title="Unfollower nel tempo">
            <UnfollowTimelineChart data={flow} />
          </SectionCard>
        )}

        {tenureDays.length > 0 && (
          <SectionCard
            note="Da quando hanno iniziato a seguirti (data dell'export) fino al rilevamento dell'uscita (caricamento del file): l'inizio è preciso, la fine è il momento in cui ce ne siamo accorti."
            title="Fedeltà degli unfollower"
          >
            <TenureHistogram data={tenureHistogram(tenureDays)} />
          </SectionCard>
        )}

        {allUnfollowers.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <h3 className="min-w-0 flex-1 text-sm font-semibold">
                  Ultimi unfollower rilevati
                </h3>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    aria-label="Scarica JSON degli unfollower"
                    className="rounded-xl"
                    size="sm"
                    variant="outline"
                    onPress={exportJson}
                  >
                    <span>
                      <span className="hidden sm:inline">Scarica </span>
                      JSON
                    </span>
                  </Button>
                  <Button
                    aria-label="Scarica CSV degli unfollower"
                    className="rounded-xl"
                    size="sm"
                    variant="outline"
                    onPress={exportCsv}
                  >
                    <span>
                      <span className="hidden sm:inline">Scarica </span>
                      CSV
                    </span>
                  </Button>
                </div>
              </div>
              <p className="text-xs text-default-400 leading-relaxed">
                {toUnfollow > 0 && (
                  <Chip
                    className="mr-1.5 align-middle"
                    color="danger"
                    size="sm"
                    variant="soft"
                  >
                    {toUnfollow} da togliere
                  </Chip>
                )}
                &quot;Uscito il&quot; è la data in cui l&apos;abbiamo rilevato
                dall&apos;export. I cambi di nome sono esclusi, come gli account
                non disponibili.
              </p>
            </div>
            <div className="flex flex-col">
              {recentUnfollowers.slice(0, 25).map((u) => (
                <UnfollowerRow
                  key={`${u.username}-${u.detectedAt}`}
                  detectedAt={u.detectedAt}
                  isMarked={marked.has(u.username)}
                  since={u.since}
                  stillFollowing={u.stillFollowing}
                  username={u.username}
                  onToggleMark={onToggleMark}
                  onToggleUnavailable={onToggleUnavailable}
                />
              ))}
            </div>
            {excludedUnfollowers.length > 0 && (
              <div className="flex flex-col gap-1">
                <Button
                  className="rounded-xl self-start"
                  size="sm"
                  variant="ghost"
                  onPress={() => setShowExcluded((v) => !v)}
                >
                  {showExcluded ? "Nascondi" : "Mostra"}{" "}
                  {excludedUnfollowers.length} non disponibili esclusi
                </Button>
                {showExcluded &&
                  excludedUnfollowers.map((u) => (
                    <ExcludedUnfollowerRow
                      key={`${u.username}-${u.detectedAt}`}
                      manual={unavailable.has(u.username)}
                      username={u.username}
                      onUndo={onToggleUnavailable}
                    />
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Card "Relazioni": la fotografia dell'ultimo export in tre liste (reciproci /
// non ti ricambiano / ti seguono). È SEMPRE renderizzata — anche senza nessun
// export ancora caricato — perché è una sezione stabile della pagina, non l'esito
// di un upload.
//
// Le liste sono ferme all'ultimo export: la Graph API non espone la lista
// follower, quindi tra un upload e l'altro non c'è modo di accorgersi che
// qualcuno ha ricominciato a seguirti. Per questo la testata mostra sempre l'età
// dell'export e "Non ti ricambiano" ha l'azione "ora mi segue" (override manuale,
// azzerato dal prossimo export completo).

type RelationList = "mutuals" | "notFollowingBack" | "fans";

const RELATION_LABELS: Record<RelationList, string> = {
  mutuals: "Reciproci",
  notFollowingBack: "Non ricambiano",
  fans: "Ti seguono",
};

// Oltre questa età l'export è troppo vecchio per fidarsi delle liste (il cron
// manda già un promemoria settimanale).
const STALE_EXPORT_DAYS = 14;

const daysSince = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();

  return ms > 0 ? Math.floor(ms / 86_400_000) : 0;
};

function RelationshipsCard({
  relationships,
  marked,
  serverMarked,
  overrides,
  tags,
  onToggle,
  onToggleOverride,
  onSetTag,
}: {
  relationships: InstagramRelationships | undefined;
  marked: Set<string>;
  // Verità del server sulle spunte: cambia solo a ogni fetch, non ai toggle
  // ottimistici. Serve a congelare l'ordinamento senza farlo reagire ai click.
  serverMarked: string[] | undefined;
  overrides: Set<string>;
  tags: Record<string, InstagramAccountTag>;
  onToggle: (username: string, value: boolean) => void;
  onToggleOverride: (username: string, value: boolean) => void;
  onSetTag: (username: string, tag: InstagramAccountTag | null) => void;
}) {
  const [list, setList] = useState<RelationList>("notFollowingBack");
  const [pickedFilter, setPickedFilter] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Le liste dal server hanno già applicato gli override noti al momento del
  // fetch; qui riapplico quelli cambiati DOPO, così "ora mi segue" (e il suo
  // annullamento) sposta la riga all'istante invece che al prossimo caricamento.
  const serverOverrides = useMemo(
    () => new Set(relationships?.overrides ?? []),
    [relationships?.overrides],
  );

  const mutuals = useMemo(() => {
    const base = (relationships?.mutuals ?? []).filter(
      (u) => !serverOverrides.has(u) || overrides.has(u),
    );
    const added = (relationships?.notFollowingBack ?? []).filter((u) =>
      overrides.has(u),
    );

    return [...base, ...added].sort((a, b) => a.localeCompare(b));
  }, [relationships, serverOverrides, overrides]);

  const notFollowingBack = useMemo(() => {
    const base = (relationships?.notFollowingBack ?? []).filter(
      (u) => !overrides.has(u),
    );
    const restored = (relationships?.mutuals ?? []).filter(
      (u) => serverOverrides.has(u) && !overrides.has(u),
    );

    return [...base, ...restored].sort((a, b) => a.localeCompare(b));
  }, [relationships, serverOverrides, overrides]);

  const fans = relationships?.fans ?? [];

  // I tolti non contano più tra chi non ti ricambia: il conteggio segue lo stato
  // ottimistico, così scende appena premi "Ho smesso di seguirlo".
  const counts = {
    mutuals: mutuals.length,
    notFollowingBack: notFollowingBack.filter((u) => !marked.has(u)).length,
    fans: fans.length,
  };
  const users =
    list === "mutuals"
      ? mutuals
      : list === "notFollowingBack"
        ? notFollowingBack
        : fans;

  // Spunta "tolto" e tag hanno senso solo su chi non ti ricambia: è l'unica lista
  // su cui stai decidendo se togliere il follow.
  const manageable = list === "notFollowingBack";

  // Nascosti dalla lista "da gestire": chi era già tolto all'ultimo fetch.
  // Parte dalla verità del server e non dallo stato ottimistico `marked`, così
  // un profilo appena tolto resta barrato sul posto (sparire all'istante sarebbe
  // disorientante in una lista lunga) ed esce al prossimo caricamento. Restano
  // consultabili (e ripristinabili) dal filtro "Tolti".
  const serverHidden = useMemo(
    () => new Set(serverMarked ?? []),
    [serverMarked],
  );
  const pending = useMemo(
    () => (manageable ? users.filter((u) => !serverHidden.has(u)) : users),
    [manageable, users, serverHidden],
  );

  // Default: "senza tag" solo se ci sono davvero profili da triare, altrimenti
  // "tutti". Prima saltava da solo su "persona" nascondendo vip e pagine.
  const autoFilter = useMemo(
    () => (pending.some((u) => !tags[u]) ? "none" : "all"),
    [pending, tags],
  );
  const tagFilter = manageable ? (pickedFilter ?? autoFilter) : "all";

  const filtered = useMemo(() => {
    if (tagFilter === "eliminati") return users.filter((u) => marked.has(u));
    if (tagFilter === "none") return pending.filter((u) => !tags[u]);
    if (
      tagFilter === "persona" ||
      tagFilter === "vip" ||
      tagFilter === "pagina"
    ) {
      return pending.filter((u) => tags[u] === tagFilter);
    }

    return pending;
    // `marked` serve solo al filtro "Tolti"; per gli altri il contenuto non deve
    // cambiare quando togli qualcuno.
  }, [
    users,
    pending,
    tags,
    tagFilter,
    tagFilter === "eliminati" ? marked : null,
  ]);

  const listKey = `${list}|${filtered.length}|${tagFilter}`;

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (current - 1) * pageSize,
    current * pageSize,
  );

  // Torna a pagina 1 quando cambia davvero la lista mostrata, non a ogni refetch
  // delle statistiche (`users` è una nuova reference ogni volta).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPage(1);
  }, [listKey]);

  // Seleziona-tutti come negli iscritti: agisce sui soli elementi in pagina.
  const allOnPageSelected =
    pageItems.length > 0 && pageItems.every((u) => marked.has(u));
  const someOnPageSelected =
    !allOnPageSelected && pageItems.some((u) => marked.has(u));
  const toggleSelectAllOnPage = () => {
    const next = !allOnPageSelected;

    for (const u of pageItems) {
      if (marked.has(u) !== next) onToggle(u, next);
    }
  };

  const age = daysSince(relationships?.capturedAt);
  const stale = age != null && age > STALE_EXPORT_DAYS;

  return (
    <div className="rounded-xl border border-default-100 bg-default-50 p-3 sm:p-4 flex flex-col gap-3">
      {/* Testata: cosa stai guardando e a che data è ferma */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">Relazioni</h3>
          {/* Data dell'ultimo export: diventa gialla se è più vecchia di
              STALE_EXPORT_DAYS, al posto del vecchio chip "Export vecchio". */}
          <p
            className={clsx(
              "text-xs",
              stale ? "text-warning" : "text-default-400",
            )}
          >
            {relationships?.capturedAt
              ? `Ultimo update ${new Date(
                  relationships.capturedAt,
                ).toLocaleDateString("it-IT", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "2-digit",
                })}`
              : "Nessun export ancora importato"}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {relationships?.available && !relationships.reliable && (
            <Chip color="danger" size="sm" variant="soft">
              Export incompleto
            </Chip>
          )}
          {overrides.size > 0 && (
            <Chip color="default" size="sm" variant="soft">
              {overrides.size} corretti a mano
            </Chip>
          )}
        </div>
      </div>

      {!relationships?.available ? (
        <p className="text-xs text-default-400 py-6 text-center leading-relaxed">
          Le liste compaiono dopo il primo export automatico che include{" "}
          <strong>Follower</strong> e <strong>Seguiti</strong>.
        </p>
      ) : (
        <>
          {!relationships.reliable && (
            <p className="text-xs text-default-500 leading-relaxed rounded-lg bg-warning-soft/30 border border-warning/40 p-3">
              L&apos;ultimo export conteneva molti meno follower di quelli reali
              (probabilmente richiesto con un <strong>periodo ristretto</strong>
              ): le liste qui sotto contengono falsi positivi. Controlla che
              l&apos;export programmato su Meta sia impostato su{" "}
              <strong>&quot;Da sempre&quot;</strong>.
            </p>
          )}

          {/* Selettore lista: controllo segmentato a tre colonne uguali, così
              su mobile resta su una riga sola con conteggio e nome impilati. */}
          <div
            aria-label="Lista da mostrare"
            className="grid grid-cols-3 gap-1 rounded-xl bg-default-100 p-1"
            role="group"
          >
            {(Object.keys(RELATION_LABELS) as RelationList[]).map((key) => {
              const active = list === key;

              return (
                <button
                  key={key}
                  aria-pressed={active}
                  className={clsx(
                    "flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-2 transition-colors sm:flex-row sm:gap-1.5",
                    "outline-none focus-visible:ring-2 focus-visible:ring-danger",
                    active
                      ? "bg-background shadow-sm"
                      : "text-default-500 hover:text-foreground",
                  )}
                  type="button"
                  onClick={() => setList(key)}
                >
                  <span
                    className={clsx(
                      "text-base font-semibold tabular-nums leading-none sm:text-sm",
                      active && "text-danger",
                    )}
                  >
                    {counts[key]}
                  </span>
                  <span className="whitespace-nowrap text-center text-[11px] font-medium tracking-tight sm:text-sm sm:tracking-normal">
                    {RELATION_LABELS[key]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Barra della lista "da gestire": spunta tutti + filtro per tag.
              Il filtro resta visibile anche quando non dà risultati, così si
              può sempre tornare indietro. */}
          {manageable && users.length > 0 && (
            <div className="flex items-center gap-3 border-b border-default-200 pb-2 pl-2">
              {filtered.length > 0 ? (
                <Checkbox
                  aria-label="Spunta tutti i profili in pagina"
                  isIndeterminate={someOnPageSelected}
                  isSelected={allOnPageSelected}
                  onChange={toggleSelectAllOnPage}
                >
                  <CheckboxContent>
                    <CheckboxControl>
                      <CheckboxIndicator />
                    </CheckboxControl>
                  </CheckboxContent>
                </Checkbox>
              ) : null}
              <span className="flex-1 min-w-0 truncate text-xs text-default-400">
                {filtered.length} profili
              </span>
              <AdminSelect
                aria-label="Filtra per tag"
                className="w-32 shrink-0"
                options={[
                  { key: "all", label: "Tutti" },
                  ...TAG_OPTIONS.map((t) => ({ key: t.key, label: t.label })),
                  { key: "none", label: "Senza tag" },
                  { key: "eliminati", label: "Tolti" },
                ]}
                selectedKey={tagFilter}
                onSelectionChange={(key) => {
                  if (key != null) {
                    setPickedFilter(String(key));
                    setPage(1);
                  }
                }}
              />
            </div>
          )}

          {users.length === 0 ? (
            <p className="text-xs text-default-400 py-4 text-center">
              {list === "notFollowingBack"
                ? "Tutti i tuoi seguiti ti ricambiano 🎉"
                : list === "fans"
                  ? "Segui tutti quelli che ti seguono."
                  : "Nessun profilo reciproco."}
            </p>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-default-400 py-4 text-center">
              {tagFilter === "all"
                ? "Hai già gestito tutti i profili 🎉"
                : "Nessun profilo con questo filtro."}
            </p>
          ) : (
            <>
              <div className="flex flex-col">
                {pageItems.map((u) =>
                  manageable ? (
                    <ManageableRow
                      key={u}
                      isMarked={marked.has(u)}
                      tag={tags[u]}
                      username={u}
                      onSetTag={onSetTag}
                      onToggle={onToggle}
                      onToggleOverride={onToggleOverride}
                    />
                  ) : overrides.has(u) ? (
                    <OverrideRow
                      key={u}
                      username={u}
                      onUndo={onToggleOverride}
                    />
                  ) : (
                    <UserRow key={u} username={u} />
                  ),
                )}
              </div>

              <div className="flex items-center justify-center gap-2 pt-1">
                <Button
                  isIconOnly
                  aria-label="Pagina precedente"
                  className="rounded-xl"
                  isDisabled={current <= 1}
                  size="sm"
                  variant="secondary"
                  onPress={() => setPage(current - 1)}
                >
                  ←
                </Button>
                <span className="text-sm text-default-500 whitespace-nowrap px-1">
                  {current} / {totalPages}
                </span>
                <Button
                  isIconOnly
                  aria-label="Pagina successiva"
                  className="rounded-xl"
                  isDisabled={current >= totalPages}
                  size="sm"
                  variant="secondary"
                  onPress={() => setPage(current + 1)}
                >
                  →
                </Button>
                <AdminSelect
                  aria-label="Profili per pagina"
                  className="w-16 sm:w-20 ml-1"
                  options={PAGE_SIZE_OPTIONS.map((n) => ({
                    key: String(n),
                    label: String(n),
                  }))}
                  selectedKey={String(pageSize)}
                  onSelectionChange={(key) => {
                    if (key != null) {
                      setPageSize(Number(key));
                      setPage(1);
                    }
                  }}
                />
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

// Riga di un profilo spostato a mano tra i reciproci con "ora mi segue": resta
// distinguibile e annullabile finché il prossimo export non conferma.
function OverrideRow({
  username,
  onUndo,
}: {
  username: string;
  onUndo: (username: string, value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 px-2 border-b border-default-100 text-sm">
      <a
        className="min-w-0 truncate font-medium hover:underline"
        href={`https://instagram.com/${username}`}
        rel="noreferrer"
        target="_blank"
      >
        @{username}
      </a>
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-[10px] text-default-400 hidden sm:inline">
          corretto a mano · da confermare al prossimo export
        </span>
        <Button
          aria-label={`Annulla la correzione su ${username}`}
          className="rounded-xl"
          size="sm"
          variant="outline"
          onPress={() => onUndo(username, false)}
        >
          Annulla
        </Button>
      </div>
    </div>
  );
}

// Menu "⋯" delle righe: raccoglie le azioni secondarie, così ogni riga resta su
// una sola linea anche su mobile.
function RowMenu({
  label,
  children,
  onAction,
}: {
  label: string;
  children: React.ReactNode;
  onAction: (key: string) => void;
}) {
  return (
    <Dropdown>
      <Dropdown.Trigger
        aria-label={label}
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-lg leading-none text-default-500 outline-none transition-colors hover:bg-default-100 hover:text-foreground focus-visible:ring-2 focus-visible:ring-danger"
      >
        <span aria-hidden className="-mt-1.5">
          …
        </span>
      </Dropdown.Trigger>
      <Dropdown.Popover className="min-w-44" placement="bottom end">
        <Dropdown.Menu onAction={(key) => onAction(String(key))}>
          {children}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

const TAG_CHIP_COLOR: Record<
  InstagramAccountTag,
  "success" | "warning" | "accent"
> = {
  persona: "success",
  vip: "warning",
  pagina: "accent",
};

// Riga della lista "Non ti ricambiano". Tutta la riga segna/toglie la spunta
// "tolto" (come negli iscritti newsletter). Su desktop categoria e azioni sono
// in linea; su mobile la categoria diventa un chip accanto al nome e categoria +
// "Ora mi segue" stanno nel menu "…". Username, select e menu sono esclusi dal
// toggle via `data-no-row-toggle`.
function ManageableRow({
  username,
  isMarked,
  tag,
  onToggle,
  onToggleOverride,
  onSetTag,
}: {
  username: string;
  isMarked: boolean;
  tag: InstagramAccountTag | undefined;
  onToggle: (username: string, value: boolean) => void;
  onToggleOverride: (username: string, value: boolean) => void;
  onSetTag: (username: string, tag: InstagramAccountTag | null) => void;
}) {
  const fromControl = (target: EventTarget) =>
    (target as HTMLElement).closest("[data-no-row-toggle]") != null;
  const tagLabel = TAG_OPTIONS.find((t) => t.key === tag)?.label;

  return (
    <div
      aria-pressed={isMarked}
      className="flex items-center gap-3 py-2 px-2 -mx-2 rounded-xl border-b border-default-100 text-sm hover:bg-default-50 transition-colors cursor-pointer select-none"
      role="button"
      tabIndex={0}
      onClick={(e) => {
        if (!fromControl(e.target)) onToggle(username, !isMarked);
      }}
      onKeyDown={(e) => {
        if (fromControl(e.target)) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggle(username, !isMarked);
        }
      }}
    >
      <Checkbox
        aria-label={`Segna ${username} come tolto`}
        className="pointer-events-none"
        isSelected={isMarked}
      >
        <CheckboxControl>
          <CheckboxIndicator />
        </CheckboxControl>
      </Checkbox>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <a
          data-no-row-toggle
          className={clsx(
            "min-w-0 truncate font-medium hover:underline",
            isMarked && "line-through text-default-400",
          )}
          href={`https://instagram.com/${username}`}
          rel="noreferrer"
          target="_blank"
        >
          @{username}
        </a>
        {tag && (
          <Chip
            className="shrink-0 sm:hidden"
            color={TAG_CHIP_COLOR[tag]}
            size="sm"
            variant="soft"
          >
            {tagLabel}
          </Chip>
        )}
      </div>

      {/* Desktop: azioni in linea */}
      <div
        data-no-row-toggle
        className="hidden shrink-0 items-center gap-1.5 sm:flex"
      >
        {!isMarked && (
          <Button
            aria-label={`Ho smesso di seguire ${username}`}
            className="rounded-xl font-semibold"
            size="sm"
            variant="danger"
            onPress={() => onToggle(username, true)}
          >
            Ho smesso di seguirlo
          </Button>
        )}
        <Button
          aria-label={`${username} ora ti segue`}
          className="rounded-xl"
          size="sm"
          variant="outline"
          onPress={() => onToggleOverride(username, true)}
        >
          Ora mi segue
        </Button>
        <AdminSelect
          aria-label={`Categoria di ${username}`}
          className="w-28 shrink-0"
          options={[
            { key: "none", label: "Categoria" },
            ...TAG_OPTIONS.map((t) => ({ key: t.key, label: t.label })),
          ]}
          selectedKey={tag ?? "none"}
          triggerClassName={tag ? TAG_TRIGGER_CLASS[tag] : undefined}
          onSelectionChange={(key) =>
            onSetTag(
              username,
              key && key !== "none"
                ? (String(key) as InstagramAccountTag)
                : null,
            )
          }
        />
      </div>

      {/* Mobile: tutto nel menu */}
      <div data-no-row-toggle className="sm:hidden">
        <RowMenu
          label={`Azioni per ${username}`}
          onAction={(key) => {
            if (key === "follows") onToggleOverride(username, true);
            else if (key === "untag") onSetTag(username, null);
            else onSetTag(username, key as InstagramAccountTag);
          }}
        >
          {TAG_OPTIONS.map((t) => (
            <Dropdown.Item key={t.key} id={t.key} textValue={t.label}>
              <span className="flex-1">{t.label}</span>
              {tag === t.key && (
                <span aria-hidden className="text-danger">
                  ✓
                </span>
              )}
            </Dropdown.Item>
          ))}
          {tag ? (
            <Dropdown.Item id="untag" textValue="Togli categoria">
              Togli categoria
            </Dropdown.Item>
          ) : null}
          <Dropdown.Item id="follows" textValue="Ora mi segue">
            Ora mi segue
          </Dropdown.Item>
        </RowMenu>
      </div>
    </div>
  );
}

// Riga di "Ultimi unfollower rilevati". Il nome apre il profilo: se lo segui
// ancora e lo togli, "Ho smesso di seguirlo" lo registra (annullabile). Se il
// profilo risulta "Pagina non disponibile", la voce nel menu "…" lo esclude dai
// conteggi. Una riga sola a ogni larghezza: su mobile il pulsante si accorcia.
function UnfollowerRow({
  username,
  detectedAt,
  since,
  stillFollowing,
  isMarked,
  onToggleMark,
  onToggleUnavailable,
}: {
  username: string;
  detectedAt: string;
  since: string | null;
  stillFollowing: boolean | null | undefined;
  isMarked: boolean;
  onToggleMark: (username: string, value: boolean) => void;
  onToggleUnavailable: (username: string, value: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-2 py-2.5 px-2 border-b border-default-100 text-sm sm:gap-3">
      <div className="min-w-0 flex-1">
        <a
          className={clsx(
            "block font-medium truncate hover:underline",
            isMarked && "line-through text-default-400",
          )}
          href={`https://instagram.com/${username}`}
          rel="noreferrer"
          target="_blank"
        >
          @{username}
        </a>
        {/* Su mobile due righe corte (uscita / da quando seguiva), da sm una. */}
        <p className="text-xs text-default-400">
          {isMarked ? (
            "hai smesso di seguirlo"
          ) : (
            <>
              <span className="block sm:inline">
                uscito il {dateFmt(detectedAt)}
              </span>
              {(since || stillFollowing === false) && (
                <span className="block sm:inline">
                  <span className="hidden sm:inline"> · </span>
                  {since ? `seguiva dal ${dateFmt(since)}` : ""}
                  {since && stillFollowing === false ? " · " : ""}
                  {stillFollowing === false ? "non lo segui" : ""}
                </span>
              )}
            </>
          )}
        </p>
      </div>
      {isMarked ? (
        <Button
          aria-label={`Annulla: segui ancora ${username}`}
          className="shrink-0 rounded-xl"
          size="sm"
          variant="outline"
          onPress={() => onToggleMark(username, false)}
        >
          Annulla
        </Button>
      ) : (
        stillFollowing && (
          <Button
            aria-label={`Ho smesso di seguire ${username}`}
            className="shrink-0 rounded-xl font-semibold"
            size="sm"
            variant="danger"
            onPress={() => onToggleMark(username, true)}
          >
            <span className="sm:hidden">Tolto</span>
            <span className="hidden sm:inline">Ho smesso di seguirlo</span>
          </Button>
        )
      )}
      <RowMenu
        label={`Altre azioni per ${username}`}
        onAction={(key) => {
          if (key === "unavailable") onToggleUnavailable(username, true);
        }}
      >
        <Dropdown.Item id="unavailable" textValue="Pagina non disponibile">
          Pagina non disponibile
        </Dropdown.Item>
      </RowMenu>
    </div>
  );
}

// Unfollower escluso perché l'account non è disponibile. Quelli segnati a mano
// si possono ripristinare; quelli rilevati in automatico (spariti sia dai
// follower sia dai seguiti nello stesso export) no, perché vengono dai dati.
function ExcludedUnfollowerRow({
  username,
  manual,
  onUndo,
}: {
  username: string;
  manual: boolean;
  onUndo: (username: string, value: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 px-2 border-b border-default-100 text-sm text-default-400">
      <a
        className="min-w-0 truncate hover:underline"
        href={`https://instagram.com/${username}`}
        rel="noreferrer"
        target="_blank"
      >
        @{username}
      </a>
      <div className="flex items-center gap-2 ml-auto">
        <span className="text-xs">
          {manual
            ? "segnato non disponibile"
            : "sparito anche dai seguiti · disattivato"}
        </span>
        {manual && (
          <Button
            aria-label={`Annulla: ${username} è disponibile`}
            className="rounded-xl"
            size="sm"
            variant="outline"
            onPress={() => onUndo(username, false)}
          >
            Annulla
          </Button>
        )}
      </div>
    </div>
  );
}

function UserList({
  title,
  users,
  emptyLabel,
  note,
}: {
  title: string;
  users: string[];
  emptyLabel: string;
  note?: string;
}) {
  return (
    <div className="rounded-xl border border-default-100 bg-default-50 p-4 flex flex-col gap-1">
      <h3 className="text-sm font-semibold">{title}</h3>
      {note && <p className="text-[10px] text-default-400 mb-1">{note}</p>}
      {users.length === 0 ? (
        <p className="text-xs text-default-400">{emptyLabel}</p>
      ) : (
        <div className="flex flex-col max-h-72 overflow-y-auto">
          {users.slice(0, 100).map((u) => (
            <UserRow key={u} username={u} />
          ))}
          {users.length > 100 && (
            <p className="text-xs text-default-400 pt-1">
              …e altri {users.length - 100}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function UserRow({ username, sub }: { username: string; sub?: string }) {
  return (
    <a
      className="flex items-center justify-between gap-3 py-2 px-2 border-b border-default-100 text-sm hover:bg-default-100 rounded-lg transition-colors"
      href={`https://instagram.com/${username}`}
      rel="noreferrer"
      target="_blank"
    >
      <span className="font-medium truncate">@{username}</span>
      {sub && <span className="text-xs text-default-400 shrink-0">{sub}</span>}
    </a>
  );
}
