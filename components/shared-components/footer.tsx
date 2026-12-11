import { usePathname } from "next/navigation";
import { proxyImageUrl } from "@/utils/proxyImageUrl";
import { useFooterStore } from "@/stores/footer";
import { useGeneralStore } from "@/stores/general";
import React, { createContext, useContext, useState, useEffect } from "react";
import { useResScale } from "@/hooks/useResScale";
import { useFitText } from "@/hooks/useFitText";

export const HideSlideFootersContext = createContext(false);

export default function Footer({ previewMode = false, height }: { previewMode?: boolean; height?: number }) {
  const hidden = useContext(HideSlideFootersContext) && height == null;
  const pathname = usePathname();
  const isEditor = pathname.includes("/editor") && !previewMode;

  const leftImage = useFooterStore((state) => state.leftImage);
  const middleImage = useFooterStore((state) => state.middleImage);
  const rightImage = useFooterStore((state) => state.rightImage);
  const leftType = useFooterStore((state) => state.leftType);
  const middleType = useFooterStore((state) => state.middleType);
  const rightType = useFooterStore((state) => state.rightType);
  const leftText = useFooterStore((state) => state.leftText);
  const middleText = useFooterStore((state) => state.middleText);
  const rightText = useFooterStore((state) => state.rightText);
  const backgroundColor = useFooterStore((state) => state.backgroundColor);
  const timeTextColor = useFooterStore((state) => state.timeTextColor);
  const footerBaseHeight = useFooterStore((state) => state.footerBaseHeight);

  const resolution = useGeneralStore((state) => state.resolution);
  const resScale = useResScale(resolution);
  const footerHeight = height ?? (isEditor ? 50 : footerBaseHeight * resScale);

  const [currentTime, setCurrentTime] = useState("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const timeString = now.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setCurrentTime(timeString);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);

    return () => clearInterval(interval);
  }, []);

  const imgMaxHeight = footerHeight * 0.72;
  const fontSize = Math.max(10, footerHeight * 0.38);
  const fontSizeStr = `${fontSize}px`;

  const leftTextRef = useFitText(fontSizeStr, [leftText, fontSize], 8, footerHeight);
  const middleTextRef = useFitText(fontSizeStr, [middleText, fontSize], 8, footerHeight);
  const rightTextRef = useFitText(fontSizeStr, [rightText, fontSize], 8, footerHeight);

  const renderSection = (type: string, image: string, text: string, altText: string, textRef?: ReturnType<typeof useFitText>) => {
    if (type === "none") {
      return null;
    } else if (type === "time") {
      return (
        // Tabular digits: every numeral takes the same width, so the clock
        // stays put as the seconds tick instead of nudging left and right.
        <div style={{ color: timeTextColor, fontSize, fontWeight: 500, lineHeight: 1, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
          {currentTime}
        </div>
      );
    } else if (type === "text") {
      return (
        <div
          ref={textRef as React.RefObject<HTMLDivElement>}
          style={{ color: timeTextColor }}
          dangerouslySetInnerHTML={{ __html: text }}
        />
      );
    } else if (image) {
      return (
        <img
          src={proxyImageUrl(image)}
          alt={altText}
          style={{ height: imgMaxHeight, width: "auto", objectFit: "contain" }}
        />
      );
    }
    return null;
  };

  if (hidden) return null;

  return (
    <div
      className={`flex items-center gap-4 overflow-hidden ${
        isEditor ? "rounded-b-lg" : "flex-shrink-0"
      }`}
      style={{
        backgroundColor,
        height: footerHeight,
        paddingLeft: footerHeight * 0.24,
        paddingRight: footerHeight * 0.24,
      }}
    >
      <div className="flex-1 min-w-0 flex items-center overflow-hidden">
        {renderSection(leftType, leftImage, leftText, "Left Footer", leftTextRef)}
      </div>
      <div className="flex-1 min-w-0 flex items-center justify-center overflow-hidden">
        {renderSection(middleType, middleImage, middleText, "Middle Footer", middleTextRef)}
      </div>
      <div className="flex-1 min-w-0 flex items-center justify-end overflow-hidden">
        {renderSection(rightType, rightImage, rightText, "Right Footer", rightTextRef)}
      </div>
    </div>
  );
}
