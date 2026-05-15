import React from "react";
import Experience3D from "./Experience3D";

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen font-sans text-neutral-900 selection:bg-amber-400/50 overflow-hidden" id="app-layout">
      {/* Yellow/White Circular Visuals Background */}
      <div className="yellow-visuals" id="bg-visuals" />
      <div className="oled-grain" id="bg-grain" />

      {/* 3D Scene */}
      <Experience3D />

      {/* Main Content Area */}
      <main className="relative z-10 h-screen w-screen overflow-hidden pointer-events-none" id="content-area">
        <div className="pointer-events-auto h-full w-full">
          {children}
        </div>
      </main>
    </div>
  );
}
