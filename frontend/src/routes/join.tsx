import { createFileRoute } from "@tanstack/react-router";
import { AuthExperience } from "@/components/marketplace/auth-form";

export const Route = createFileRoute("/join")({
  head: () => ({
    meta: [
      { title: "Create your account | BookMyVendor" },
      { name: "description", content: "Join BookMyVendor to discover event professionals or showcase your services." },
      { property: "og:title", content: "Create your account | BookMyVendor" },
      { property: "og:description", content: "Join BookMyVendor to discover event professionals or showcase your services." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: JoinPage,
});

function JoinPage() {
  return <AuthExperience mode="register" initialRole="consumer" />;
}