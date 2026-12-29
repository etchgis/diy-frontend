import { proxyImageUrl } from "@/utils/proxyImageUrl";
import { useAvailableImage } from "@/lib/uploadedImages";
import { useQRStore } from "./store";
import { useGeneralStore } from "@/stores/general";
import QRCode from "react-qr-code";
import Footer from "@/components/shared-components/footer";
import { useResScale } from "@/hooks/useResScale";
import { usePathname } from "next/navigation";
import HtmlTextEditor from "@/components/shared-components/html-text-editor";

function toLinkHref(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    return ["http:", "https:", "mailto:", "tel:"].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}

export default function QRSlidePreview({
  slideId,
  previewMode = false,
  interactive = false,
}: {
  slideId: string;
  previewMode?: boolean;
  interactive?: boolean;
}) {
  const text = useQRStore((state) => state.slides[slideId]?.text || "");
  const setText = useQRStore((state) => state.setText);
  const url = useQRStore((state) => state.slides[slideId]?.url || "");
  const backgroundColor = useQRStore(
    (state) => state.slides[slideId]?.backgroundColor || "#192F51"
  );
  const textColor = useQRStore(
    (state) => state.slides[slideId]?.textColor || "#ffffff"
  );
  const qrSize = useQRStore((state) => state.slides[slideId]?.qrSize || 5);
  const bgImage = useAvailableImage(useQRStore((state) => state.slides[slideId]?.bgImage || ""));
  const logoImage = useQRStore(
    (state) => state.slides[slideId]?.logoImage || ""
  );
  const textSize = useQRStore(
    (state) => state.slides[slideId]?.textSize || 5
  );

  const pathname = usePathname();
  const isEditor = pathname.includes("/editor") && !previewMode;
  const defaultFontFamily = useGeneralStore((state) => state.defaultFontFamily);
  const showFooter = useGeneralStore((state) => state.slides.find((s) => s.id === slideId)?.showFooter ?? true);
  const logoBaseHeight = useGeneralStore((state) => state.logoBaseHeight);
  const resolution = useGeneralStore((state) => state.resolution);
  const resScale = useResScale(resolution);
  const logoHeight = isEditor ? logoBaseHeight : logoBaseHeight * resScale;

  // Convert 1-10 scale to multiplier (5 = 1.0x, 1 = 0.6x, 10 = 1.5x)
  const textSizeMultiplier = 0.5 + textSize * 0.1;

  const containerSize = isEditor ? `${2 * qrSize}rem` : `calc(${qrSize * 8}*var(--cqh))`;
  const qrPixelSize = 32 * qrSize;
  const href = interactive && !isEditor ? toLinkHref(url) : null;
  const linkProps = href ? { href, target: "_blank", rel: "noopener noreferrer" } : null;

  return (
    <div
      className="w-full h-full flex flex-col justify-between overflow-hidden mb-6 relative"
      style={{
        backgroundColor: !bgImage ? backgroundColor : undefined,
        backgroundImage: bgImage ? `url(${proxyImageUrl(bgImage)})` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
        color: textColor,
        fontFamily: defaultFontFamily && defaultFontFamily !== 'System Default' ? defaultFontFamily : undefined,
      }}
    >
      {/* Logo (only if present) */}
      {logoImage && (
        <img
          src={proxyImageUrl(logoImage)}
          alt="Logo"
          className="absolute top-6 right-6 object-contain z-20"
          style={{ height: logoHeight }}
        />
      )}

      {/* QR Code and Text */}
      <div className="flex flex-col items-center justify-center flex-1" style={{ padding: isEditor ? '1rem 1rem' : 'calc(6*var(--cqh)) calc(8*var(--cqw))' }}>
        <div className="bg-white mb-4" style={{ padding: isEditor ? "1rem" : "calc(2*var(--cqh))" }}>
          <div
            className="flex items-center justify-center"
            style={{
              width: containerSize,
              height: containerSize,
            }}
          >
            {url && linkProps ? (
              <a {...linkProps} aria-label="Open link" className="block w-full h-full">
                <QRCode value={url} size={qrPixelSize} style={{ width: "100%", height: "100%" }} />
              </a>
            ) : url ? (
              <QRCode value={url} size={qrPixelSize} style={{ width: "100%", height: "100%" }} />
            ) : (
              <div className="text-gray-400" style={{ fontSize: isEditor ? "0.875rem" : "calc(3*var(--cqh))" }}>No QR Code Data</div>
            )}
          </div>
        </div>
        <div
          className={`font-medium text-center w-full ${isEditor ? "border-2 border-[#11d1f7] rounded px-2 py-1" : ""}`}
          style={{
            color: textColor,
            fontSize: isEditor ? `${18 * textSizeMultiplier}px` : `calc(${4 * textSizeMultiplier}*var(--cqh))`,
          }}
        >
          {isEditor ? (
            <HtmlTextEditor
              content={text}
              onChange={(html) => setText(slideId, html)}
              textColor={textColor}
              fontSize={Math.round(18 * textSizeMultiplier)}
              minHeight="1.4em"
            />
          ) : (
            <div className="rich-text-content" dangerouslySetInnerHTML={{ __html: text || "" }} />
          )}
        </div>
        {linkProps && (
          <a
            {...linkProps}
            className="inline-block font-semibold rounded-full bg-white text-[#192F51] no-underline"
            style={{
              marginTop: "calc(3*var(--cqh))",
              padding: "calc(1.5*var(--cqh)) calc(5*var(--cqh))",
              fontSize: "calc(3*var(--cqh))",
            }}
          >
            Open link
          </a>
        )}
      </div>

      {/* Footer */}
      {showFooter && <Footer previewMode={previewMode} />}
    </div>
  );
}
