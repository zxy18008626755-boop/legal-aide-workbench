import { useCallback, useLayoutEffect, useRef, useState } from "react";

type ReadingAnchor = { stageCode: string; centerRatio: number };
type TrackGeometry = { viewportWidth: number; trackWidth: number; cardWidth: number };

export function useTimelineNavigation({
  caseId,
  currentStageCode,
  currentIndex,
  itemCount,
  isVertical,
}: {
  caseId: string;
  currentStageCode: string | undefined;
  currentIndex: number;
  itemCount: number;
  isVertical: boolean;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef<HTMLDivElement>(null);
  const context = useRef({ key: "", interacted: false });
  const readingAnchor = useRef<ReadingAnchor | null>(null);
  const [navigation, setNavigation] = useState({ previous: false, next: false });

  const scrollToCurrent = useCallback((behavior: ScrollBehavior = "auto") => {
    const viewport = viewportRef.current;
    const current = currentRef.current;
    if (!viewport || !current) return;
    const viewportBounds = viewport.getBoundingClientRect();
    const currentBounds = current.getBoundingClientRect();
    const left =
      viewport.scrollLeft +
      currentBounds.left -
      viewportBounds.left -
      (viewport.clientWidth - currentBounds.width) / 2;
    viewport.scrollTo({ left: boundedLeft(viewport, left), behavior });
  }, []);

  const rememberReadingPosition = useCallback((preferredStageCode?: string) => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track || !viewport.clientWidth) return;
    const bounds = viewport.getBoundingClientRect();
    const cards = [...track.querySelectorAll<HTMLElement>("[data-stage-code]")];
    const visible = cards.filter((card) => {
      const rect = card.getBoundingClientRect();
      return rect.right > bounds.left + 1 && rect.left < bounds.right - 1;
    });
    const focusedCode =
      document.activeElement instanceof HTMLElement
        ? document.activeElement.closest<HTMLElement>("[data-stage-anchor-code]")?.dataset
            .stageAnchorCode
        : undefined;
    const preferred = cards.find((card) => card.dataset.stageCode === preferredStageCode);
    const focused = cards.find((card) => card.dataset.stageCode === focusedCode);
    const center = bounds.left + viewport.clientWidth / 2;
    const card =
      preferred && visible.includes(preferred)
        ? preferred
        : focused && visible.includes(focused)
          ? focused
          : visible.reduce<HTMLElement | null>((nearest, candidate) => {
              const candidateRect = candidate.getBoundingClientRect();
              const nearestRect = nearest?.getBoundingClientRect();
              return !nearestRect ||
                Math.abs(candidateRect.left + candidateRect.width / 2 - center) <
                  Math.abs(nearestRect.left + nearestRect.width / 2 - center)
                ? candidate
                : nearest;
            }, null);
    if (!card?.dataset.stageCode) return;
    const rect = card.getBoundingClientRect();
    readingAnchor.current = {
      stageCode: card.dataset.stageCode,
      centerRatio: (rect.left + rect.width / 2 - bounds.left) / viewport.clientWidth,
    };
  }, []);

  const restoreReadingPosition = useCallback(() => {
    const viewport = viewportRef.current;
    const anchor = readingAnchor.current;
    if (!viewport || !anchor) return;
    const card = [
      ...(trackRef.current?.querySelectorAll<HTMLElement>("[data-stage-code]") ?? []),
    ].find((item) => item.dataset.stageCode === anchor.stageCode);
    if (!card) return;
    const bounds = viewport.getBoundingClientRect();
    const rect = card.getBoundingClientRect();
    // Keep the same card at its prior relative position. If the new viewport
    // cannot accommodate that position, keep the card fully readable instead.
    const halfWidth = Math.min(rect.width, viewport.clientWidth) / 2;
    const targetCenter = Math.max(
      halfWidth,
      Math.min(anchor.centerRatio * viewport.clientWidth, viewport.clientWidth - halfWidth),
    );
    const left = viewport.scrollLeft + rect.left + rect.width / 2 - bounds.left - targetCenter;
    viewport.scrollTo({ left: boundedLeft(viewport, left), behavior: "auto" });
  }, []);

  useLayoutEffect(() => {
    const key = JSON.stringify([caseId, currentStageCode, isVertical]);
    if (context.current.key !== key) {
      context.current = { key, interacted: false };
      readingAnchor.current = null;
    }
    if (isVertical || context.current.interacted) return;
    const positionCurrent = () => {
      if (currentStageCode) scrollToCurrent();
      else viewportRef.current?.scrollTo({ left: 0, behavior: "auto" });
    };
    positionCurrent();
    // Router restoration runs later in this commit. Correct it once unless
    // the user has already started reading another stage.
    const frame = requestAnimationFrame(() => {
      if (context.current.key === key && !context.current.interacted) positionCurrent();
    });
    return () => cancelAnimationFrame(frame);
  }, [caseId, currentStageCode, currentIndex, isVertical, itemCount, scrollToCurrent]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (isVertical || !viewport || !track) return;
    const measure = (): TrackGeometry => ({
      viewportWidth: viewport.clientWidth,
      trackWidth: viewport.scrollWidth,
      cardWidth: track.firstElementChild?.getBoundingClientRect().width ?? 0,
    });
    let geometry = measure();
    const updateNavigation = () => {
      const previous = viewport.scrollLeft > 1;
      const next = viewport.scrollLeft < viewport.scrollWidth - viewport.clientWidth - 1;
      setNavigation((existing) =>
        existing.previous === previous && existing.next === next ? existing : { previous, next },
      );
    };
    const onScroll = () => {
      // Resizing can clamp scrollLeft before ResizeObserver runs. Do not mistake
      // that browser adjustment for the user's new reading position.
      if (sameGeometry(geometry, measure())) rememberReadingPosition();
      updateNavigation();
    };
    const onResize = () => {
      const measured = measure();
      if (!sameGeometry(geometry, measured)) {
        if (context.current.interacted) restoreReadingPosition();
        else if (currentRef.current) scrollToCurrent();
        else viewport.scrollTo({ left: 0, behavior: "auto" });
      }
      geometry = measure();
      rememberReadingPosition();
      updateNavigation();
    };
    rememberReadingPosition();
    updateNavigation();
    viewport.addEventListener("scroll", onScroll, { passive: true });
    const observer = new ResizeObserver(onResize);
    observer.observe(viewport);
    observer.observe(track);
    return () => {
      viewport.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [itemCount, isVertical, rememberReadingPosition, restoreReadingPosition, scrollToCurrent]);

  const markNavigationUsed = () => {
    context.current.interacted = true;
    rememberReadingPosition();
  };
  const markStageUsed = (stageCode: string) => {
    context.current.interacted = true;
    rememberReadingPosition(stageCode);
  };
  const browse = (direction: -1 | 1) => {
    markNavigationUsed();
    const viewport = viewportRef.current;
    if (!viewport) return;
    const cardWidth = trackRef.current?.firstElementChild?.getBoundingClientRect().width ?? 272;
    viewport.scrollBy({
      left: direction * Math.max(cardWidth + 12, viewport.clientWidth - cardWidth / 2),
      behavior: navigationBehavior(),
    });
  };
  const returnToCurrent = () => {
    context.current.interacted = false;
    readingAnchor.current = null;
    scrollToCurrent(navigationBehavior());
  };
  return {
    viewportRef,
    trackRef,
    currentRef,
    navigation,
    markNavigationUsed,
    markStageUsed,
    browse,
    returnToCurrent,
  };
}

function boundedLeft(viewport: HTMLElement, left: number) {
  return Math.max(0, Math.min(left, viewport.scrollWidth - viewport.clientWidth));
}
function sameGeometry(a: TrackGeometry, b: TrackGeometry) {
  return (
    Math.abs(a.viewportWidth - b.viewportWidth) < 0.5 &&
    Math.abs(a.trackWidth - b.trackWidth) < 0.5 &&
    Math.abs(a.cardWidth - b.cardWidth) < 0.5
  );
}
function navigationBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}
