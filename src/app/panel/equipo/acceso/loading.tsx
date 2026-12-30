// Every panel page folder has its own loading.tsx: a navigation only
// re-renders below the deepest shared segment, and the dev validation checks
// each page's own boundary, so a single boundary higher up is not enough.
export { PanelSkeleton as default } from "@/components/ui/panel-skeleton";
