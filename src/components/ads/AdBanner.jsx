import { useEffect, useRef } from "react";
import { Crown } from "lucide-react";
import { Link } from "react-router-dom";
import { useSubscription } from "../../context/SubscriptionContext";

const ADSENSE_CLIENT_ID = String(
  import.meta.env.VITE_ADSENSE_CLIENT_ID || "ca-pub-9340218109016936"
).trim();
const DEFAULT_SLOT_ID = String(import.meta.env.VITE_ADSENSE_SLOT_ID || "").trim();

let scriptInjected = false;
function loadAdSenseScript(clientId) {
  if (typeof document === "undefined" || !clientId || scriptInjected) return;
  scriptInjected = true;
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  script.crossOrigin = "anonymous";
  document.head.appendChild(script);
}

/**
 * Policy-safe Google AdSense banner.
 * - Completely hidden for Velora Pro subscribers (ad-free perk).
 * - Never renders when offline or before VITE_ADSENSE_CLIENT_ID is set.
 * - Never crashes if blocked by an ad blocker.
 */
export default function AdBanner({ slotId = DEFAULT_SLOT_ID, label = "Sponsored" }) {
  const { isPro } = useSubscription();
  const pushedRef = useRef(false);

  const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
  const canRender = Boolean(!isPro && ADSENSE_CLIENT_ID && slotId && isOnline);

  useEffect(() => {
    if (!canRender || pushedRef.current) return;
    loadAdSenseScript(ADSENSE_CLIENT_ID);
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushedRef.current = true;
    } catch {
      // Ignore ad-blocker or script-load timing errors gracefully
    }
  }, [canRender]);

  if (!canRender) return null;

  return (
    <aside className="ad-banner" aria-label="Advertisement">
      <div className="ad-banner-meta">
        <span>{label}</span>
        <Link to="/billing" className="ad-remove-link">
          <Crown size={12} /> Go ad-free with Pro
        </Link>
      </div>
      <div className="ad-banner-slot">
        <ins
          className="adsbygoogle"
          style={{ display: "block" }}
          data-ad-client={ADSENSE_CLIENT_ID}
          data-ad-slot={slotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
