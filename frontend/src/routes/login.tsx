import { createFileRoute } from "@tanstack/react-router";
import { AuthExperience } from "@/components/marketplace/auth-form";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Log in | BookMyVendor" },
      { name: "description", content: "Log in to your BookMyVendor account." },
      { property: "og:title", content: "Log in | BookMyVendor" },
      { property: "og:description", content: "Log in to your BookMyVendor account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  return <AuthExperience mode="login" initialRole="consumer" />;
}