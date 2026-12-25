// ========================== MAIN IMPORTS ========================== //
// Tab "Notifiche" della dashboard admin: broadcast push a tutti i dispositivi
// dell'app iOS iscritti a una categoria (stesso spirito del broadcast newsletter).

import type { Session } from "@supabase/supabase-js";
import type {
  AdminPushSendResponse,
  AdminPushStatsResponse,
  PushTopicKey,
} from "@/types/api";

import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Chip,
  Input,
  Label,
  Spinner,
  TextArea,
  TextField,
} from "@heroui/react";

import AdminSelect from "@/components/admin/adminSelect";
import { InlineNotice, useNotice } from "@/components/admin/inlineNotice";
import { catalog } from "@/config/catalog";
import { liveEventsData } from "@/config/liveEvents.data";
import { EF_BASE } from "@/lib/supabase";

// ========================== CONFIG ========================== //
const TOPICS: { key: PushTopicKey; label: string }[] = [
  { key: "release", label: "Nuova uscita" },
  { key: "presave", label: "Pre-save" },
  { key: "live", label: "Concerto" },
  { key: "video", label: "Video" },
  { key: "news", label: "News" },
];

const TOPIC_LABEL = Object.fromEntries(TOPICS.map((t) => [t.key, t.label]));

const TITLE_MAX = 100;
const BODY_MAX = 400;

// ========================== COMPONENT ========================== //
export default function PushSection({ session }: { session: Session }) {
  const [stats, setStats] = useState<AdminPushStatsResponse | null>(null);
  const [topic, setTopic] = useState<PushTopicKey>("release");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [sending, setSending] = useState<"test" | "all" | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const { notice, notify, clearNotice } = useNotice();

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    }),
    [session.access_token],
  );

  // Pagine dell'app da aprire al tap, in due livelli: tipo (Pagine, Singoli,
  // EP, Album, Concerti) e voce specifica. Release e live dal catalogo (fonte unica).
  const linkGroups = useMemo(() => {
    const releases = (kind: string) =>
      catalog
        .filter((r) => r.kind === kind)
        .map((r) => ({ key: `/${r.slug}`, label: r.title }));
    const groups = [
      {
        key: "pages",
        label: "Pagine",
        items: [
          { key: "/", label: "Home" },
          { key: "/musica", label: "Musica" },
          { key: "/live", label: "Live" },
          { key: "/chi-sono", label: "Su Lacco" },
          { key: "/newsletter", label: "Newsletter" },
          { key: "/contatti", label: "Contatti" },
        ],
      },
      { key: "single", label: "Singoli", items: releases("Singolo") },
      { key: "ep", label: "EP", items: releases("EP") },
      { key: "album", label: "Album", items: releases("Album") },
      {
        key: "live",
        label: "Concerti",
        items: liveEventsData.map((e) => ({
          key: `/live/${e.slug}`,
          label: e.title,
        })),
      },
    ];

    return groups.filter((g) => g.items.length > 0);
  }, []);
  const [linkGroup, setLinkGroup] = useState("pages");
  const linkItems =
    linkGroups.find((g) => g.key === linkGroup)?.items ?? linkGroups[0].items;

  // Incrementato dopo ogni invio per ricaricare contatori e storico.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    fetch(`${EF_BASE}/admin-push`, { headers: authHeaders })
      .then((res) => res.json() as Promise<AdminPushStatsResponse>)
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch(() => {
        if (!cancelled) {
          notify("load", "danger", "Errore nel caricamento delle notifiche");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authHeaders, reloadKey, notify]);

  const send = async (test: boolean) => {
    setSending(test ? "test" : "all");
    clearNotice();
    try {
      const res = await fetch(`${EF_BASE}/admin-push`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ topic, title, body, url: url || null, test }),
      });
      const data = (await res.json()) as AdminPushSendResponse;

      if (!data.ok) {
        notify("send", "danger", data.error ?? "Invio non riuscito");

        return;
      }
      if (data.targeted === 0) {
        notify(
          "send",
          "warning",
          test
            ? "Nessun dispositivo di prova registrato"
            : "Nessun dispositivo iscritto a questa categoria",
        );

        return;
      }
      notify(
        "send",
        "success",
        `${test ? "Prova inviata" : "Notifica inviata"}: ${data.sent}/${data.targeted}` +
          (data.removed ? ` (${data.removed} dispositivi rimossi)` : ""),
      );
      if (!test) {
        setTitle("");
        setBody("");
        setLinkGroup("pages");
        setUrl("/");
      }
      setReloadKey((k) => k + 1);
    } catch {
      notify("send", "danger", "Invio non riuscito");
    } finally {
      setSending(null);
      setConfirmAll(false);
    }
  };

  const devices = stats?.devices;
  const recipients = devices?.byTopic[topic] ?? 0;
  const canSend = title.trim().length > 0 && body.trim().length > 0;

  if (!stats) {
    return (
      <div className="flex flex-col items-center gap-3 py-12">
        {notice ? (
          <>
            <InlineNotice at="load" notice={notice} />
            <Button
              className="rounded-xl"
              size="sm"
              variant="outline"
              onPress={() => {
                clearNotice();
                setReloadKey((k) => k + 1);
              }}
            >
              Riprova
            </Button>
          </>
        ) : (
          <Spinner />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* ====== Dispositivi ====== */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-default-100 p-4">
          <p className="text-xs text-default-500">Dispositivi</p>
          <p className="text-2xl font-semibold">{devices?.total ?? 0}</p>
        </div>
        {TOPICS.map((t) => (
          <div key={t.key} className="rounded-2xl bg-default-50 p-4">
            <p className="text-xs text-default-500">{t.label}</p>
            <p className="text-xl font-semibold">
              {devices?.byTopic[t.key] ?? 0}
            </p>
          </div>
        ))}
      </div>

      {!stats.configured && (
        <p className="rounded-xl bg-warning/10 p-3 text-sm">
          Chiave APNs non ancora configurata: aggiungi i secrets APNS_KEY_P8,
          APNS_KEY_ID, APNS_TEAM_ID e APNS_BUNDLE_ID su Supabase (serve
          l&apos;Apple Developer Program).
        </p>
      )}

      {/* ====== Composer ====== */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium">Categoria</p>
          <AdminSelect
            aria-label="Categoria"
            options={TOPICS.map((t) => ({ key: t.key, label: t.label }))}
            selectedKey={topic}
            onSelectionChange={(k) => k && setTopic(k as PushTopicKey)}
          />
        </div>
        <TextField
          className="flex flex-col gap-1.5"
          maxLength={TITLE_MAX}
          value={title}
          onChange={setTitle}
        >
          <Label>Titolo</Label>
          <Input placeholder="Es: bella al buio è fuori" />
        </TextField>
        <TextField
          className="flex flex-col gap-1.5"
          maxLength={BODY_MAX}
          value={body}
          onChange={setBody}
        >
          <Label>Testo</Label>
          <TextArea placeholder="Es: Il nuovo singolo è disponibile ovunque. Ascoltalo ora 🎧" />
        </TextField>
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium">Apri al tocco</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <AdminSelect
              aria-label="Tipo di pagina da aprire"
              options={linkGroups.map((g) => ({ key: g.key, label: g.label }))}
              selectedKey={linkGroup}
              onSelectionChange={(k) => {
                const group = linkGroups.find((g) => g.key === k);

                if (!group) return;
                setLinkGroup(group.key);
                setUrl(group.items[0].key);
              }}
            />
            <AdminSelect
              aria-label="Pagina da aprire"
              options={linkItems}
              selectedKey={url}
              onSelectionChange={(k) => typeof k === "string" && setUrl(k)}
            />
          </div>
        </div>

        {/* Anteprima stile banner iOS */}
        <div className="rounded-2xl bg-default-100 p-3 shadow-sm">
          <div className="flex items-start gap-3">
            <img
              alt=""
              className="size-9 rounded-lg"
              src="/apple-touch-icon.png"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {title || "Titolo"}
              </p>
              <p className="line-clamp-4 text-sm text-default-600">
                {body || "Testo della notifica"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            className="rounded-xl"
            isDisabled={!canSend || !stats.configured || sending !== null}
            variant="outline"
            onPress={() => void send(true)}
          >
            {sending === "test" ? <Spinner size="sm" /> : null}
            Invia prova ({devices?.sandbox ?? 0})
          </Button>
          {confirmAll ? (
            <>
              <Button
                className="rounded-xl"
                variant="ghost"
                onPress={() => setConfirmAll(false)}
              >
                Annulla
              </Button>
              <Button
                className="rounded-xl"
                isDisabled={sending !== null}
                variant="danger"
                onPress={() => void send(false)}
              >
                {sending === "all" ? <Spinner size="sm" /> : null}
                Conferma invio a {recipients}
              </Button>
            </>
          ) : (
            <Button
              className="rounded-xl"
              isDisabled={
                !canSend ||
                !stats.configured ||
                recipients === 0 ||
                sending !== null
              }
              variant="danger"
              onPress={() => setConfirmAll(true)}
            >
              Invia a {recipients} dispositivi
            </Button>
          )}
        </div>
        <InlineNotice at="send" className="text-right" notice={notice} />
        <InlineNotice at="load" className="text-right" notice={notice} />
        <p className="text-xs text-default-500">
          &quot;Invia prova&quot; arriva solo alle build installate da Xcode e
          non finisce nello storico.
        </p>
      </div>

      {/* ====== Storico ====== */}
      {stats.history && stats.history.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Storico</p>
          <ul className="flex flex-col divide-y divide-default-100 rounded-2xl bg-default-50">
            {stats.history.map((h) => (
              <li key={h.id} className="flex flex-col gap-1 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Chip size="sm">{TOPIC_LABEL[h.topic] ?? h.topic}</Chip>
                  <span className="truncate font-medium">{h.title}</span>
                </div>
                <p className="line-clamp-2 text-sm text-default-600">
                  {h.body}
                </p>
                <p className="text-xs text-default-500">
                  {new Date(h.createdAt).toLocaleString("it-IT")} · inviate{" "}
                  {h.sent}
                  {h.failed ? ` · fallite ${h.failed}` : ""}
                  {h.url ? ` · ${h.url}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
