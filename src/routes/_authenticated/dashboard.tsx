import { createFileRoute } from "@tanstack/react-router";
import { Control } from "./control";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "MOPSENTRY — Home" }] }),
  component: Control,
});
