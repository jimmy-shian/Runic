import React, { useEffect, useState } from 'react';
import {
  isAllowedUrl,
  renderRichAnnouncementHtml,
  renderRichTitleHtml,
  RICH_STYLE_CSS,
} from '../src/lib/shared/richTextSanitizer';
import {
  fetchEligibleAnnouncement,
  markDismissed,
  STUDIO_ANNOUNCEMENTS_URL,
  StudioAnnouncement,
} from '../src/lib/shared/studioAnnouncements';

export { STUDIO_ANNOUNCEMENTS_URL };
export type { StudioAnnouncement };

interface Props {
  appId: string;
  blocked: boolean;
  defaultTag?: string;
  okLabel?: string;
  onVisibilityChange?: (visible: boolean) => void;
}

export const StudioAnnouncementOverlay: React.FC<Props> = ({
  appId,
  blocked,
  defaultTag = '官方公告',
  okLabel = '我知道了',
  onVisibilityChange,
}) => {
  const [announcement, setAnnouncement] = useState<StudioAnnouncement | null>(null);
  const isVisible = !blocked && Boolean(announcement);

  useEffect(() => {
    onVisibilityChange?.(isVisible);
    return () => {
      if (isVisible) onVisibilityChange?.(false);
    };
  }, [isVisible, onVisibilityChange]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchEligibleAnnouncement(appId, {
      timeoutMs: 6000,
      signal: controller.signal,
    }).then((matched) => {
      if (!controller.signal.aborted) {
        setAnnouncement(matched);
      }
    });

    return () => {
      controller.abort();
    };
  }, [appId]);

  if (blocked || !announcement) return null;

  const dismissible = announcement.dismissible !== false;
  const hasCta = Boolean(announcement.cta_text?.trim() && isAllowedUrl(announcement.cta_url));
  const tagText = announcement.tag?.trim() || defaultTag;

  const handleDismiss = () => {
    markDismissed(announcement);
    setAnnouncement(null);
  };

  const handleCta = () => {
    const url = announcement.cta_url?.trim();
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
    if (dismissible) handleDismiss();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999990,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: '#14110E',
        color: '#F3EAD8',
        padding:
          'calc(env(safe-area-inset-top, 0px) + 18px) max(20px, env(safe-area-inset-right, 0px)) calc(env(safe-area-inset-bottom, 0px) + 18px) max(20px, env(safe-area-inset-left, 0px))',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span
          style={{
            display: 'inline-block',
            padding: '5px 11px',
            borderRadius: 6,
            background: '#211B16',
            border: '1px solid #3D3126',
            color: '#F3EAD8',
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          {tagText}
        </span>
        {dismissible && (
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="關閉"
            style={{
              width: 34,
              height: 34,
              borderRadius: 6,
              border: '1px solid #3D3126',
              background: '#211B16',
              color: '#CBBFA9',
              fontSize: 14,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        )}
      </div>

      <div
        style={{
          width: '100%',
          maxWidth: 460,
          margin: '0 auto',
          background: '#1B1612',
          border: '1px solid #3D3126',
          borderRadius: 12,
          padding: 22,
          boxShadow: '0 20px 48px rgba(0,0,0,0.65)',
        }}
      >
        <style>{RICH_STYLE_CSS}</style>
        {announcement.title && (
          <h2
            style={{ margin: 0, fontSize: 21, fontWeight: 800, lineHeight: 1.35, color: '#F3EAD8' }}
            dangerouslySetInnerHTML={{ __html: renderRichTitleHtml(announcement.title) }}
          />
        )}
        {announcement.message && (
          <div
            className="yesolve-ann-rich"
            style={{
              marginTop: 12,
              maxHeight: '42vh',
              overflowY: 'auto',
              fontSize: 15,
              lineHeight: 1.65,
              color: '#CBBFA9',
            }}
            dangerouslySetInnerHTML={{ __html: renderRichAnnouncementHtml(announcement.message) }}
          />
        )}
        <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {hasCta && (
            <button
              type="button"
              onClick={handleCta}
              style={{
                width: '100%',
                minHeight: 46,
                borderRadius: 6,
                border: 0,
                background: '#F3EAD8',
                color: '#14110E',
                fontSize: 15,
                fontWeight: 700,
                cursor: 'pointer',
                padding: '0 16px',
              }}
            >
              {announcement.cta_text}
            </button>
          )}
          {dismissible && (
            <button
              type="button"
              onClick={handleDismiss}
              style={{
                width: '100%',
                minHeight: 46,
                borderRadius: 6,
                border: hasCta ? '1px solid #3D3126' : 0,
                background: hasCta ? '#211B16' : '#F3EAD8',
                color: hasCta ? '#F3EAD8' : '#14110E',
                fontSize: hasCta ? 14 : 15,
                fontWeight: 700,
                cursor: 'pointer',
                padding: '0 16px',
              }}
            >
              {okLabel}
            </button>
          )}
        </div>
      </div>

      <div
        style={{
          textAlign: 'center',
          fontSize: 11,
          letterSpacing: '0.18em',
          color: '#736654',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        }}
      >
        YESOLVE STUDIO
      </div>
    </div>
  );
};
