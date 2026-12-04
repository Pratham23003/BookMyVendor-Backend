import { createFileRoute } from "@tanstack/react-router";
import { AuthExperience } from "@/components/marketplace/auth-form";

export const Route = createFileRoute("/join/vendor")({
  head: () => ({
    meta: [
      { title: "Become an event vendor | BookMyVendor" },
      { name: "description", content: "Create a vendor profile and showcase your event services on BookMyVendor." },
      { property: "og:title", content: "Become an event vendor | BookMyVendor" },
      { property: "og:description", content: "Create a vendor profile and showcase your event services on BookMyVendor." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VendorJoinPage,
});

function VendorJoinPage() {
  return <AuthExperience mode="register" initialRole="vendor" />;
}