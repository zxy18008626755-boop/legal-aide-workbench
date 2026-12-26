import { QueryClient } from "@tanstack/react-query";
import { createBrowserHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    ...(window.location.protocol === "file:"
      ? {
          history: createBrowserHistory({
            // Desktop startup settings belong to the outer URL, not route search.
            parseLocation: () => {
              const route = new URL(window.location.hash.slice(1) || "/", "http://local.invalid");
              return {
                href: `${route.pathname}${route.search}${route.hash}`,
                pathname: route.pathname,
                search: route.search,
                hash: route.hash,
                state: window.history.state ?? { __TSR_index: 0, __TSR_key: crypto.randomUUID() },
              };
            },
            createHref: (href) => `${window.location.pathname}${window.location.search}#${href}`,
          }),
        }
      : {}),
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};

export type AppRouter = ReturnType<typeof getRouter>;
