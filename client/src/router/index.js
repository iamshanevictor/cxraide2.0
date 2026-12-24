import { createRouter, createWebHistory } from "vue-router";

const pages = [
  {
    path: "/",
    name: "landing",
    component: () => import("../views/LandingSaaSView.vue"),
    meta: { layout: "blank" },
  },
  {
    path: "/demo",
    name: "demo",
    component: () => import("../views/DemoWorkspaceView.vue"),
    meta: { layout: "public" },
  },
  {
    path: "/research",
    name: "research",
    component: () => import("../views/ResearchView.vue"),
    meta: { layout: "public" },
  },
  {
    path: "/metrics",
    name: "metrics",
    component: () => import("../views/MetricsDashboardView.vue"),
    meta: { layout: "public" },
  },
  {
    path: "/about",
    name: "about",
    component: () => import("../views/AboutView.vue"),
    meta: { layout: "public" },
  },
];

const routes = [
  ...pages,
  // Unknown paths return visitors to the public landing page.
  {
    path: "/:pathMatch(.*)*",
    redirect: "/",
  },
];

// Get the base URL from environment variables or use a default value
const baseUrl = import.meta.env?.VITE_BASE_URL || "/";

const router = createRouter({
  history: createWebHistory(baseUrl),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;

    if (to.hash) {
      return {
        el: to.hash,
        behavior: "smooth",
      };
    }

    return { top: 0 };
  },
});

export default router;
