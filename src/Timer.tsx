import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  Pause,
  Play,
  SkipForward,
  SkipBack,
  Square,
  RotateCcw,
  PictureInPicture2,
  Volume2,
  VolumeX,
  Check,
  FastForward,
  TriangleAlert,
  History,
  LayoutPanelTop,
  PanelTop,
  PanelBottom,
  PanelLeft,
  PanelRight,
  RectangleHorizontal,
  X,
} from "lucide-react";
import type {
  Locale,
  Session,
  SessionResponse,
  PublicSession,
  SoundSettings,
} from "../shared/model";
import {
  timerView,
  shouldPlayWarning,
  warningThresholdSeconds,
  plannedStartTimestamp,
  runnableBlocks,
} from "../shared/domain";
import { useI18n } from "./i18n";
import { TIMER_COLORS, timerVisualState } from "../shared/timer-visual";
import { serverNow } from "./clock";
import { durationLabel } from "./ui";
import {
  FLOATING_SIZE,
  floatingBounds,
  floatingFit,
  type FloatingTarget,
} from "./floating-layout";

let audioContext: AudioContext | null = null;
async function enableAudio() {
  if (!audioContext || audioContext.state === "closed")
    audioContext = new AudioContext();
  await audioContext.resume();
  return audioContext;
}
export async function chime(settings: SoundSettings, end = false) {
  try {
    const context = await enableAudio();
    const now = context.currentTime;
    const frequencies =
      settings.sound === "digital"
        ? [880, 660]
        : settings.sound === "soft"
          ? [440, 554]
          : [659, 880];
    frequencies.slice(0, end ? 2 : 1).forEach((frequency, i) => {
      const oscillator = context.createOscillator(),
        gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, now + i * 0.22);
      gain.gain.linearRampToValueAtTime(
        settings.volume * 0.28,
        now + i * 0.22 + 0.02,
      );
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.22 + 0.65);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now + i * 0.22);
      oscillator.stop(now + i * 0.22 + 0.7);
    });
  } catch {
    /* A browser can suspend audio until the next user gesture. */
  }
}

export interface AudioFrame {
  sessionId: string;
  runStart: number | null;
  blockId: string | null;
  remaining: number;
  elapsed: number;
  duration: number;
  deadline: number | null;
  status: Session["run"]["status"];
  revision: number;
  warned: boolean;
  ended: boolean;
}
/** Track the current execution, rather than a permanent block-ID set. A return
 * to a previous block gets fresh alerts; pause/resume keeps the same alerts. */
export function timerAudioStep(
  previous: AudioFrame | null,
  session: Session,
  now: number,
  audible: boolean,
): { frame: AudioFrame; warning: boolean; end: boolean } {
  const view = timerView(session, now),
    run = session.run;
  const duration = (view.block?.duration ?? 0) * 60;
  const sameBlock =
    !!previous &&
    previous.sessionId === session.id &&
    previous.runStart === run.runStartedAt &&
    previous.blockId === run.blockId;
  const replayed =
    sameBlock &&
    (run.status === "running" || run.status === "paused") &&
    previous.revision !== run.revision &&
    run.elapsedBeforePause === 0 &&
    view.elapsedSeconds + 0.01 < previous.elapsed;
  const sameExecution = sameBlock && !replayed;
  const threshold = warningThresholdSeconds(session.sound, duration);
  const frame: AudioFrame = {
    sessionId: session.id,
    runStart: run.runStartedAt,
    blockId: run.blockId,
    remaining: view.remainingSeconds,
    elapsed: view.elapsedSeconds,
    duration,
    deadline:
      run.status === "running" && run.startedAt !== null
        ? run.startedAt + (duration - run.elapsedBeforePause) * 1000
        : null,
    status: run.status,
    revision: run.revision,
    // Added time (an extension, or an edited block resumed later) re-arms an
    // alert once the remaining time is back above its trigger point.
    warned: sameExecution
      ? previous.warned &&
        !(threshold !== null && view.remainingSeconds > threshold)
      : threshold !== null && view.remainingSeconds <= threshold,
    ended: sameExecution
      ? previous.ended && view.remainingSeconds <= 0
      : view.remainingSeconds <= 0,
  };
  let warning = false,
    end = false;
  if (sameExecution && previous && run.status === "running") {
    warning = shouldPlayWarning(
      session.sound,
      duration,
      previous.remaining,
      view.remainingSeconds,
      previous.warned,
    );
    end =
      session.sound.atEnd &&
      !previous.ended &&
      previous.remaining > 0 &&
      view.remainingSeconds <= 0;
    frame.warned ||= warning;
    frame.ended ||= end;
  } else if (
    previous &&
    !sameExecution &&
    previous.sessionId === session.id &&
    previous.runStart === run.runStartedAt &&
    run.status !== "idle" &&
    previous.status === "running" &&
    !previous.ended &&
    previous.deadline !== null &&
    now >= previous.deadline
  ) {
    // The server can advance between two UI ticks. Account for the old deadline
    // before replacing it, including an automatic transition to finished.
    end = session.sound.atEnd;
  }
  const enabled = audible && session.sound.enabled;
  return { frame, warning: enabled && warning, end: enabled && end };
}
/** Why "from scheduled time" cannot be chosen, or null when it can. */
export function plannedStartUnavailableReason(
  plannedStart: number | null,
  now: number,
  locale: Locale = "fr",
): string | null {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  if (plannedStart === null)
    return t(
      "vérifiez la date et l’heure de début",
      "check the start date and time",
    );
  if (Math.abs(now - plannedStart) > 100_000_000_000)
    return t("heure prévue trop éloignée", "scheduled time is too far away");
  return null;
}

/** Explains that a scheduled start still ahead begins with a countdown. */
export function plannedStartCountdownLabel(
  plannedStart: number,
  now: number,
  timezone: string,
  locale: Locale,
): string {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale === "fr" ? "fr-CH" : "en-GB", {
      timeZone: timezone,
      ...options,
    });
  const day = format({ year: "numeric", month: "2-digit", day: "2-digit" });
  const when = format({
    hour: "2-digit",
    minute: "2-digit",
    ...(day.format(plannedStart) === day.format(now)
      ? {}
      : { day: "numeric", month: "short" }),
  }).format(plannedStart);
  return locale === "fr"
    ? `décompte jusqu’à ${when}`
    : `countdown until ${when}`;
}
export function clock(seconds: number) {
  const n = Math.abs(Math.ceil(seconds));
  const pad = (value: number) => String(value).padStart(2, "0");
  // Past an hour (a long countdown or block), read h:mm:ss, not 577:38.
  const body =
    n >= 3600
      ? `${Math.floor(n / 3600)}:${pad(Math.floor(n / 60) % 60)}:${pad(n % 60)}`
      : `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
  return `${seconds < 0 ? "+" : ""}${body}`;
}

/** The status line above the block's title. */
function statusLine(
  status: Session["run"]["status"],
  waiting: boolean,
  t: (fr: string, en: string) => string,
) {
  return waiting
    ? t("DÉBUT DANS", "STARTS IN")
    : status === "paused"
      ? t("EN PAUSE", "PAUSED")
      : status === "finished"
        ? t("SÉANCE TERMINÉE", "SESSION COMPLETE")
        : t("EN CE MOMENT", "RIGHT NOW");
}

export function TimerContent({
  session,
  now,
  compact = false,
}: {
  session: Session | PublicSession;
  now: number;
  compact?: boolean;
}) {
  const { t, locale } = useI18n();
  const day = session.days.find((d) => d.id === session.run.dayId);
  const playable = runnableBlocks(day?.blocks ?? []);
  const view = timerView(session, now);
  const block = view.block,
    remaining = view.remainingSeconds;
  const finished = session.run.status === "finished";
  const progress = finished ? 100 : view.progress * 100;
  const delta = view.deltaSeconds;
  const waiting = view.startsInSeconds > 0;
  const isOver = !finished && remaining < 0;
  const visual = timerVisualState(remaining, (block?.duration ?? 0) * 60);
  return (
    <div
      className={`timer-content ${compact ? "compact" : ""} ${isOver ? "overtime" : ""} ${waiting ? "waiting" : ""}`}
    >
      <div className="timer-current">
        <span className="timer-kicker">
          <span
            className={
              session.run.status === "running" ? "live-dot" : "paused-dot"
            }
          />
          {statusLine(session.run.status, waiting, t)}
        </span>
        <strong>{block?.title ?? session.title}</strong>
        <span className="timer-position">
          {day && finished
            ? day.title
            : day
              ? `${Math.max(1, playable.findIndex((b) => b.id === block?.id) + 1)} / ${playable.length} · ${day.title}`
              : ""}
        </span>
      </div>
      <div className="timer-clock">
        <strong>
          {finished ? "✓" : clock(waiting ? view.startsInSeconds : remaining)}
        </strong>
        <span>
          {finished
            ? ""
            : waiting
              ? t(
                  `avant le début · ${clock(remaining)} prévues`,
                  `until start · ${clock(remaining)} planned`,
                )
              : isOver
                ? t("de dépassement", "over time")
                : t("restantes", "remaining")}
        </span>
      </div>
      <div className="timer-track">
        <span
          className={`timer-${visual}`}
          style={{ width: `${progress}%`, background: TIMER_COLORS[visual] }}
        />
      </div>
      {!finished && view.projectedEnd !== null && (
        <div className="timer-schedule">
          <ScheduleBadge delta={delta} />
          <span className="timer-end">
            {t("Fin prévue", "Expected end")}{" "}
            {new Intl.DateTimeFormat(locale === "fr" ? "fr-CH" : "en-GB", {
              timeZone: session.timezone,
              hour: "2-digit",
              minute: "2-digit",
            }).format(view.projectedEnd)}
          </span>
          <span className="timer-left">
            {t("reste", "left")}{" "}
            {durationLabel(Math.ceil(view.dayRemainingSeconds / 60))}
          </span>
        </div>
      )}
    </div>
  );
}

/** How the day's planned end compares with now, as a coloured badge with an
 * icon so late and early stand out from "on schedule" at a glance. */
function ScheduleBadge({ delta }: { delta: number }) {
  const { t } = useI18n();
  const minutes = Math.ceil(Math.abs(delta) / 60);
  const state =
    Math.abs(delta) < 30
      ? "on-time"
      : delta < 0
        ? "early"
        : minutes >= 5
          ? "very-late"
          : "late";
  const Icon =
    state === "on-time"
      ? Check
      : state === "early"
        ? FastForward
        : TriangleAlert;
  return (
    <span className="timer-delta" data-schedule={state}>
      <Icon size={13} aria-hidden="true" />
      {state === "on-time"
        ? t("Dans le temps prévu", "Right on schedule")
        : state === "early"
          ? t(`${minutes} min d’avance`, `${minutes} min early`)
          : t(`${minutes} min de retard`, `${minutes} min late`)}
    </span>
  );
}

/** The always-on-top progress window (Document Picture-in-Picture, or a
 * popup where unavailable), shared by facilitators and visitors. Concurrent
 * controllers use distinct popup names so they own separate fallback windows. */
export function useFloatingWindow(popupName = "meetloom-progress") {
  const { t } = useI18n();
  const [floating, setFloating] = useState<Window | null>(null);
  // A popup can be moved by the page; the always-on-top window cannot.
  const [movable, setMovable] = useState(false);
  const [floatingNotice, setNotice] = useState("");
  const floatingRef = useRef<Window | null>(null);
  const opening = useRef(0);
  useEffect(
    () => () => {
      opening.current++;
      floatingRef.current?.close();
    },
    [],
  );
  const openFloating = async () => {
    setNotice("");
    if (floatingRef.current && !floatingRef.current.closed) {
      floatingRef.current.focus();
      return;
    }
    const attempt = ++opening.current;
    try {
      const pip = (
        window as unknown as {
          documentPictureInPicture?: {
            requestWindow: (options: {
              width: number;
              height: number;
            }) => Promise<Window>;
          };
        }
      ).documentPictureInPicture;
      const win = pip
        ? await pip.requestWindow(FLOATING_SIZE)
        : window.open(
            "",
            popupName,
            `popup,width=${FLOATING_SIZE.width},height=${FLOATING_SIZE.height + 42}`,
          );
      if (!win) {
        setNotice(
          t(
            "Autorisez les fenêtres contextuelles pour ouvrir la progression.",
            "Allow pop-up windows to open the progress view.",
          ),
        );
        return;
      }
      if (attempt !== opening.current) {
        win.close();
        return;
      }
      win.document.title = "MeetLoom · " + t("Progression", "Progress");
      document
        .querySelectorAll('style, link[rel="stylesheet"]')
        .forEach((node) => win.document.head.appendChild(node.cloneNode(true)));
      win.document.body.className = "floating-window";
      floatingRef.current = win;
      win.addEventListener(
        "pagehide",
        () => {
          if (floatingRef.current === win) {
            floatingRef.current = null;
            setFloating(null);
          }
        },
        { once: true },
      );
      setMovable(!pip);
      setFloating(win);
      if (!pip)
        setNotice(
          t(
            "Fenêtre séparée ouverte. Ce navigateur ne permet pas de la maintenir au premier plan.",
            "Separate window opened. This browser cannot keep it always on top.",
          ),
        );
    } catch (error) {
      setNotice(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? t(
              "Le navigateur demande un clic pour ouvrir la fenêtre. Utilisez le bouton « Afficher au premier plan ».",
              "The browser requires a click to open the window. Use the ‘Show always on top’ button.",
            )
          : t(
              "La fenêtre flottante n’est pas disponible. Réessayez dans Chrome ou Edge sur un ordinateur.",
              "The floating window is unavailable. Try Chrome or Edge on a desktop.",
            ),
      );
    }
  };
  const closeFloating = () => {
    opening.current++;
    floatingRef.current?.close();
    floatingRef.current = null;
    setFloating(null);
  };
  return { floating, movable, openFloating, closeFloating, floatingNotice };
}

/** The content of the always-on-top window. Its text follows the window's
 * size (see floating-layout.ts), and a button docks it along an edge of
 * the screen. `children` are the facilitator's controls. */
export function FloatingTimer({
  win,
  movable,
  session,
  now,
  children,
}: {
  win: Window;
  movable: boolean;
  session: Session | PublicSession;
  now: number;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const [size, setSize] = useState({
    width: win.innerWidth,
    height: win.innerHeight,
  });
  const [docking, setDocking] = useState(false);
  useEffect(() => {
    const resize = () =>
      setSize({ width: win.innerWidth, height: win.innerHeight });
    win.addEventListener("resize", resize);
    return () => win.removeEventListener("resize", resize);
  }, [win]);
  const view = timerView(session, now);
  const shown =
    session.run.status === "finished"
      ? "✓"
      : clock(
          view.startsInSeconds > 0
            ? view.startsInSeconds
            : view.remainingSeconds,
        );
  const fit = floatingFit(size.width, size.height, {
    controls: !!children,
    clockChars: shown.length,
    titleChars: (view.block?.title ?? session.title).length,
    kickerChars: statusLine(session.run.status, view.startsInSeconds > 0, t)
      .length,
    // As in TimerContent: a finished run has no schedule line or label.
    schedule: session.run.status !== "finished" && view.projectedEnd !== null,
  });
  useLayoutEffect(() => {
    const body = win.document.body;
    body.setAttribute("data-shape", fit.shape);
    body.setAttribute("data-hidden", fit.hidden.join(" "));
    body.setAttribute("data-title-lines", String(fit.titleLines));
    for (const [name, value] of Object.entries({
      u: fit.title,
      clock: fit.clock,
      detail: fit.detail,
      button: fit.button,
      "pad-x": fit.padX,
      "pad-y": fit.padY,
    }))
      body.style.setProperty(`--${name}`, `${value}px`);
  });
  const dock = (target: FloatingTarget) => {
    const screen = win.screen as Screen & {
      availLeft?: number;
      availTop?: number;
    };
    const bounds = floatingBounds(
      target,
      {
        left: screen.availLeft ?? 0,
        top: screen.availTop ?? 0,
        width: screen.availWidth,
        height: screen.availHeight,
      },
      {
        width: win.outerWidth - win.innerWidth,
        height: win.outerHeight - win.innerHeight,
      },
      movable,
    );
    try {
      win.resizeTo(bounds.width, bounds.height);
      if (bounds.left !== undefined && bounds.top !== undefined)
        win.moveTo(bounds.left, bounds.top);
    } catch {
      /* The browser may refuse; the person can still resize it by hand. */
    }
    setDocking(false);
  };
  const targets: [FloatingTarget, ReactNode, string][] = movable
    ? [
        [
          "top",
          <PanelTop key="top" />,
          t("Bandeau en haut de l’écran", "Strip along the top of the screen"),
        ],
        [
          "bottom",
          <PanelBottom key="bottom" />,
          t(
            "Bandeau en bas de l’écran",
            "Strip along the bottom of the screen",
          ),
        ],
        [
          "left",
          <PanelLeft key="left" />,
          t("Colonne à gauche de l’écran", "Column on the left of the screen"),
        ],
        [
          "right",
          <PanelRight key="right" />,
          t("Colonne à droite de l’écran", "Column on the right of the screen"),
        ],
      ]
    : [
        // Chrome and Edge never let a page move this window: it takes the
        // shape, the person drags it to the edge, and it reopens there.
        [
          "top",
          <PanelTop key="top" />,
          t(
            "Bandeau : faites-le glisser en haut ou en bas de l’écran",
            "Strip: drag it to the top or bottom of the screen",
          ),
        ],
        [
          "left",
          <PanelLeft key="left" />,
          t(
            "Colonne : faites-la glisser sur un côté de l’écran",
            "Column: drag it to a side of the screen",
          ),
        ],
      ];
  return (
    <div className="floating-layout">
      <TimerContent session={session} now={now} compact />
      <div className="floating-actions">
        {children}
        <button
          className="timer-control floating-dock-toggle"
          title={t("Ancrer sur un bord de l’écran", "Dock to a screen edge")}
          aria-label={t(
            "Ancrer sur un bord de l’écran",
            "Dock to a screen edge",
          )}
          aria-expanded={docking}
          onClick={() => setDocking(!docking)}
        >
          <LayoutPanelTop />
        </button>
      </div>
      {docking && (
        <div
          className="floating-dock"
          role="group"
          aria-label={t(
            "Ancrer sur un bord de l’écran",
            "Dock to a screen edge",
          )}
        >
          {[
            ...targets,
            [
              "default",
              <RectangleHorizontal key="default" />,
              t("Taille d’origine", "Original size"),
            ] as [FloatingTarget, ReactNode, string],
          ].map(([target, icon, label]) => (
            <button
              key={target}
              className="timer-control"
              title={label}
              aria-label={label}
              onClick={() => dock(target)}
            >
              {icon}
            </button>
          ))}
          <button
            className="timer-control"
            title={t("Fermer", "Close")}
            aria-label={t("Fermer", "Close")}
            onClick={() => setDocking(false)}
          >
            <X />
          </button>
        </div>
      )}
    </div>
  );
}

export default function Timer({
  session,
  dayId,
  canRun,
  defaultStartMode,
  action,
  showRuns,
}: {
  session: Session;
  dayId: string;
  canRun: boolean;
  defaultStartMode?: SessionResponse["defaultStartMode"];
  action: (action: string, input?: Record<string, unknown>) => Promise<void>;
  /** Opens the past runs, where every run's plan and actual times stay. */
  showRuns?: () => void;
}) {
  const { t, locale } = useI18n();
  const [now, setNow] = useState(serverNow);
  const [sound, setSound] = useState(false);
  const [chosenStartMode, setChosenStartMode] = useState<"now" | "planned">();
  const { floating, movable, openFloating, floatingNotice } =
    useFloatingWindow();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const previous = useRef<AudioFrame | null>(null);
  useEffect(() => {
    const owner = floating && !floating.closed ? floating : window;
    const timer = owner.setInterval(() => setNow(serverNow()), 250);
    return () => owner.clearInterval(timer);
  }, [floating]);
  const run = session.run;
  const previousAutomaticBlock =
    run.autoAdvance && run.lastAutoAdvance
      ? runnableBlocks(
          session.days.find((day) => day.id === run.dayId)?.blocks ?? [],
        ).find((block) => block.id === run.lastAutoAdvance!.blockId)
      : undefined;
  const running = run.status !== "idle";
  const selectedBlocks =
    session.days.find((day) => day.id === dayId)?.blocks ?? [];
  const plannedStart = useMemo(() => {
    try {
      return plannedStartTimestamp(session, dayId);
    } catch {
      return null; /* Invalid local drafts stay editable. */
    }
  }, [session.days, session.timezone, dayId]);
  const plannedUnavailable = runnableBlocks(selectedBlocks).length
    ? plannedStartUnavailableReason(plannedStart, now, locale)
    : t("ajoutez d’abord un bloc", "add a block first");
  const plannedLabel =
    plannedStart !== null && plannedStart > now
      ? plannedStartCountdownLabel(plannedStart, now, session.timezone, locale)
      : null;
  const canStartPlanned = plannedUnavailable === null;
  const startMode =
    chosenStartMode ??
    (canStartPlanned ? defaultStartMode : undefined) ??
    "now";
  useEffect(() => {
    const result = timerAudioStep(
      previous.current,
      session,
      serverNow(),
      sound,
    );
    previous.current = result.frame;
    if (result.end) void chime(session.sound, true);
    else if (result.warning) void chime(session.sound);
  }, [now, session, sound, run]);
  const atFirstBlock =
    runnableBlocks(
      session.days.find((day) => day.id === run.dayId)?.blocks ?? [],
    ).findIndex((block) => block.id === run.blockId) <= 0;
  const runAction = async (name: string, input?: Record<string, unknown>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await action(name, input);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  if (!running)
    return (
      <div className="timer-start-row">
        {canRun && (
          <>
            <select
              aria-label={t("Début du minuteur", "Timer start")}
              title={t(
                "« Depuis l’heure prévue » cale le minuteur sur l’heure de début de la journée : décompte jusqu’à cette heure si elle n’est pas encore atteinte, rattrapage du temps écoulé sinon.",
                "“From scheduled time” aligns the timer with the day's start time: it counts down until that time if it is still ahead, or catches up the elapsed time otherwise.",
              )}
              value={startMode}
              onChange={(event) =>
                setChosenStartMode(
                  event.target.value === "planned" ? "planned" : "now",
                )
              }
              disabled={busy}
            >
              <option value="now">
                {t("Commencer maintenant", "Start now")}
              </option>
              <option value="planned" disabled={!canStartPlanned}>
                {t("Depuis l’heure prévue", "From scheduled time")}
                {plannedUnavailable
                  ? ` (${plannedUnavailable})`
                  : plannedLabel && ` (${plannedLabel})`}
              </option>
            </select>
            <button
              className="button primary"
              disabled={
                busy ||
                !runnableBlocks(selectedBlocks).length ||
                (startMode === "planned" && !canStartPlanned)
              }
              onClick={() => {
                void enableAudio().catch(() => undefined);
                setSound(true);
                void runAction("start", { dayId, startMode });
              }}
            >
              <Play size={17} />
              {t("Animer la séance", "Run session")}
            </button>
          </>
        )}
      </div>
    );
  return (
    <div className="timer-wrapper">
      <div className="timer-bar">
        <TimerContent session={session} now={now} />
        <div className="timer-controls">
          {canRun && (
            <>
              <button
                className="timer-control"
                title={
                  run.status === "running"
                    ? t("Pause", "Pause")
                    : t("Reprendre", "Resume")
                }
                disabled={busy || run.status === "finished"}
                onClick={() =>
                  void runAction(run.status === "running" ? "pause" : "resume")
                }
              >
                {run.status === "running" ? (
                  <Pause size={18} />
                ) : (
                  <Play size={18} />
                )}
              </button>
              <button
                className="timer-control"
                onClick={() => void runAction("previous")}
                disabled={busy || run.status === "finished" || atFirstBlock}
                title={t(
                  "Bloc précédent : il reprend là où il en était",
                  "Previous block: it resumes where it was left",
                )}
              >
                <SkipBack size={18} />
              </button>
              <button
                className="timer-control"
                onClick={() => void runAction("next")}
                disabled={busy || run.status === "finished"}
                title={t("Bloc suivant", "Next block")}
              >
                <SkipForward size={18} />
              </button>
              <button
                className="timer-control"
                onClick={() => void runAction("extend", { seconds: 60 })}
                disabled={busy || run.status === "finished"}
                title={t(
                  "Ajouter une minute au bloc",
                  "Add one minute to this block",
                )}
              >
                +1
              </button>
              <button
                className="timer-control"
                onClick={() => void runAction("extend", { seconds: 300 })}
                disabled={busy || run.status === "finished"}
                title={t(
                  "Ajouter cinq minutes au bloc",
                  "Add five minutes to this block",
                )}
              >
                +5
              </button>
              <button
                className="timer-control"
                onClick={() => void runAction("stop")}
                disabled={busy || run.status === "finished"}
                title={t("Terminer l’animation", "Finish facilitation")}
              >
                <Square size={15} />
              </button>
              <button
                className="timer-control"
                onClick={() => void runAction("reset")}
                disabled={busy}
                title={t("Réinitialiser", "Reset")}
              >
                <RotateCcw size={16} />
              </button>
            </>
          )}
          <button
            className="timer-control"
            disabled={!session.sound.enabled}
            onClick={() => {
              setSound(!sound);
              if (!sound) void enableAudio().catch(() => undefined);
            }}
            title={
              !session.sound.enabled
                ? t(
                    "Alertes désactivées dans les réglages de la séance",
                    "Alerts are disabled in session settings",
                  )
                : sound
                  ? t("Couper le son sur cet appareil", "Mute this device")
                  : t(
                      "Activer le son sur cet appareil",
                      "Enable sound on this device",
                    )
            }
          >
            {sound && session.sound.enabled ? (
              <Volume2 size={18} />
            ) : (
              <VolumeX size={18} />
            )}
          </button>
          <button
            className="timer-control"
            onClick={openFloating}
            title={t("Fenêtre au premier plan", "Always-on-top window")}
          >
            <PictureInPicture2 size={19} />
          </button>
        </div>
      </div>
      {canRun && run.status !== "finished" && (
        <label className="autoadvance">
          <input
            type="checkbox"
            checked={run.autoAdvance}
            disabled={busy}
            onChange={(e) =>
              void runAction("configure", { autoAdvance: e.target.checked })
            }
          />
          {t(
            "Passer automatiquement au bloc suivant",
            "Automatically advance to the next block",
          )}
        </label>
      )}
      {canRun && run.status === "finished" && (
        <div className="timer-start-row">
          <span>
            {t(
              "Déroulé terminé : son plan de départ et ses durées réelles restent dans l’historique. Vous pouvez aussi :",
              "Run finished: its starting plan and actual durations stay in the history. You can also:",
            )}
          </span>
          <button
            className="button small"
            disabled={busy || !run.plannedDurations}
            onClick={() => void runAction("restore-plan")}
          >
            {t("Restaurer le plan de départ", "Restore the starting plan")}
          </button>
          <button
            className="button small"
            disabled={busy || !Object.keys(run.actualDurations ?? {}).length}
            onClick={() => void runAction("apply-actual")}
          >
            {t("Utiliser les durées réelles", "Use actual durations")}
          </button>
          {showRuns && (
            <button className="text-button" onClick={showRuns}>
              <History size={14} />
              {t("Voir les déroulés", "See past runs")}
            </button>
          )}
        </div>
      )}
      {canRun && previousAutomaticBlock && (
        <div className="timer-recovery">
          <span>
            {t("Passage automatique depuis", "Auto-advanced from")}{" "}
            <strong>{previousAutomaticBlock.title}</strong>
          </span>
          <button
            className="button small secondary"
            disabled={busy}
            onClick={() =>
              void runAction("extend", {
                blockId: previousAutomaticBlock.id,
                seconds: 60,
              })
            }
          >
            {t("+1 min au précédent", "+1 min to previous")}
          </button>
          <button
            className="button small secondary"
            disabled={busy}
            onClick={() =>
              void runAction("extend", {
                blockId: previousAutomaticBlock.id,
                seconds: 300,
              })
            }
          >
            {t("+5 min au précédent", "+5 min to previous")}
          </button>
          <small>
            {t(
              "Le minuteur revient au bloc si sa nouvelle durée n’est pas écoulée.",
              "The timer returns to this block if its new duration has not elapsed.",
            )}
          </small>
        </div>
      )}
      {floatingNotice && <p className="notice">{floatingNotice}</p>}
      {floating &&
        createPortal(
          <FloatingTimer
            win={floating}
            movable={movable}
            session={session}
            now={now}
          >
            {/* Facilitators move on without leaving the slideshow; visitors'
                windows (PublicAgenda) have no controls. */}
            {canRun && (
              <div
                className="floating-controls"
                role="group"
                aria-label={t("Animation", "Facilitation")}
              >
                <button
                  className="timer-control"
                  onClick={() => void runAction("previous")}
                  disabled={busy || run.status === "finished" || atFirstBlock}
                  title={t("Bloc précédent", "Previous block")}
                  aria-label={t("Bloc précédent", "Previous block")}
                >
                  <SkipBack size={18} />
                </button>
                <button
                  className="timer-control"
                  onClick={() =>
                    void runAction(
                      run.status === "running" ? "pause" : "resume",
                    )
                  }
                  disabled={busy || run.status === "finished"}
                  title={
                    run.status === "running"
                      ? t("Pause", "Pause")
                      : t("Reprendre", "Resume")
                  }
                  aria-label={
                    run.status === "running"
                      ? t("Pause", "Pause")
                      : t("Reprendre", "Resume")
                  }
                >
                  {run.status === "running" ? (
                    <Pause size={18} />
                  ) : (
                    <Play size={18} />
                  )}
                </button>
                <button
                  className="timer-control"
                  onClick={() => void runAction("next")}
                  disabled={busy || run.status === "finished"}
                  title={t("Bloc suivant", "Next block")}
                  aria-label={t("Bloc suivant", "Next block")}
                >
                  <SkipForward size={18} />
                </button>
              </div>
            )}
          </FloatingTimer>,
          floating.document.body,
        )}
    </div>
  );
}
