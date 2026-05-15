/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Discover from "./pages/Discover";
import Activity from "./pages/Activity";
import Settings from "./pages/Settings";

const PAGES = ["home", "discover", "activity", "settings"];

export default function App() {
  const [activeTab, setActiveTab] = useState("home");
  const [isAnimating, setIsAnimating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const switchPage = (direction: "next" | "prev" | string) => {
    if (isAnimating) return;

    let nextIndex: number;
    if (direction === "next") {
      const currentIndex = PAGES.indexOf(activeTab);
      if (currentIndex === PAGES.length - 1) return;
      nextIndex = currentIndex + 1;
    } else if (direction === "prev") {
      const currentIndex = PAGES.indexOf(activeTab);
      if (currentIndex === 0) return;
      nextIndex = currentIndex - 1;
    } else {
      nextIndex = PAGES.indexOf(direction);
      if (nextIndex === PAGES.indexOf(activeTab)) return;
    }

    const nextTab = PAGES[nextIndex];
    const isForward = nextIndex > PAGES.indexOf(activeTab);

    setIsAnimating(true);

    // GSAP Page Turn Animation
    const tl = gsap.timeline({
      onComplete: () => {
        setActiveTab(nextTab);
        setIsAnimating(false);
        // Reset position for next entrance
        gsap.set(contentRef.current, { 
          rotationY: 0, 
          opacity: 1, 
          xPercent: 0,
          scale: 1
        });
      }
    });

    tl.to(contentRef.current, {
      duration: 0.6,
      rotationY: isForward ? -90 : 90,
      opacity: 0,
      xPercent: isForward ? -20 : 20,
      scale: 0.8,
      ease: "power2.inOut"
    });
  };

  useGSAP(() => {
/*
    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 20) return; // Sensitivity threshold
      if (e.deltaY > 0) {
        switchPage("next");
      } else {
        switchPage("prev");
      }
    };

    window.addEventListener("wheel", handleWheel);
    return () => window.removeEventListener("wheel", handleWheel);
*/
  }, [activeTab, isAnimating]);

  const renderPage = () => {
    switch (activeTab) {
      case "home": return <Home />;
      case "discover": return <Discover />;
      case "activity": return <Activity />;
      case "settings": return <Settings />;
      default: return <Home />;
    }
  };

  return (
    <Layout>
      <div className="page-container" ref={containerRef}>
        <div 
          className="page-content h-full w-full" 
          ref={contentRef}
        >
          {renderPage()}
        </div>
      </div>
    </Layout>
  );
}
