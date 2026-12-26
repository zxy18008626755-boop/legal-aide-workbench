import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { getRouter, type AppRouter } from "@/router";
import { BRAND } from "@/shared/brand";
import "@/styles.css";

declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}

const root = document.getElementById("root");

document.title = BRAND.windowTitle;

if (!root) {
  throw new Error("Root element #root was not found");
}

const router = getRouter();

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
