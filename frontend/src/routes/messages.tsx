import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, MessageCircle, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SiteFooter, SiteHeader } from "@/components/marketplace/shared";
import { useAuth } from "@/hooks/use-auth";
import { workflowApi } from "@/lib/workflow-api";

export const Route = createFileRoute("/messages")({
  head: () => ({
    meta: [
      { title: "Messages | BookMyVendor" },
      { name: "description", content: "Discuss event requirements and quotations directly with vendors." },
    ],
  }),
  component: MessagesPage,
});

function MessagesPage() {
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [errorText, setErrorText] = useState("");

  const conversationsQuery = useQuery({
    queryKey: ["conversations"],
    queryFn: () => workflowApi.listConversations(),
    enabled: isAuthenticated,
    retry: false,
  });

  const conversations = conversationsQuery.data?.items ?? [];
  const activeId = selectedId ?? conversations[0]?.id ?? null;

  const messagesQuery = useQuery({
    queryKey: ["messages", activeId],
    queryFn: () => workflowApi.listMessages(activeId!),
    enabled: Boolean(isAuthenticated && activeId),
    retry: false,
  });

  const sendMutation = useMutation({
    mutationFn: (body: string) => workflowApi.sendMessage(activeId!, body),
    onSuccess: async () => {
      setDraft("");
      setErrorText("");
      await queryClient.invalidateQueries({ queryKey: ["messages", activeId] });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (err) => {
      setErrorText(err instanceof Error ? err.message : "Could not send message.");
    },
  });

  function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !activeId) return;
    void sendMutation.mutate(trimmed);
  }

  return (
    <div>
      <SiteHeader />
      <main className="mx-auto min-h-[75vh] max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <Link to="/explore" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" /> Back to explore
            </Link>
            <h1 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">Messages</h1>
          </div>
        </div>

        {authLoading ? (
          <div className="h-[420px] animate-pulse border border-border bg-muted/40" />
        ) : !isAuthenticated ? (
          <div className="border border-border bg-card p-8 text-center">
            <MessageCircle className="mx-auto size-8 text-primary" />
            <h2 className="mt-3 font-serif text-2xl">Sign in to view your conversations</h2>
            <Button className="mt-5" asChild><Link to="/login">Sign in</Link></Button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="border border-dashed border-border bg-card p-10 text-center">
            <h2 className="font-serif text-2xl">No conversations yet</h2>
            <p className="mt-2 text-sm text-muted-foreground">Send an enquiry from any vendor profile to start chatting.</p>
            <Button className="mt-5" variant="outline" asChild><Link to="/explore">Explore vendors</Link></Button>
          </div>
        ) : (
          <div className="grid min-h-[520px] border border-border bg-card md:grid-cols-[320px_minmax(0,1fr)]">
            <aside className="divide-y divide-border border-b border-border md:border-b-0 md:border-r">
              {conversations.map((conv) => {
                const title = conv.vendor?.businessName || conv.consumer?.name || "Conversation";
                const active = conv.id === activeId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    className={`w-full px-4 py-4 text-left transition-colors ${active ? "bg-secondary/60" : "hover:bg-muted/50"}`}
                  >
                    <p className="truncate font-medium text-foreground">{title}</p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">{conv.enquiry?.eventType || "Event enquiry"}</p>
                    {conv.lastMessagePreview && <p className="mt-1.5 truncate text-xs text-muted-foreground">{conv.lastMessagePreview}</p>}
                  </button>
                );
              })}
            </aside>

            <section className="flex flex-col">
              <div className="flex-1 space-y-3 overflow-y-auto p-5">
                {messagesQuery.isLoading ? (
                  <p className="text-sm text-muted-foreground">Loading messages…</p>
                ) : (messagesQuery.data?.items ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No messages yet. Say hello below.</p>
                ) : (
                  (messagesQuery.data?.items ?? []).map((msg) => {
                    const isMine = msg.senderId === user?.id;
                    return (
                      <div key={msg.id} className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                        <div className={`max-w-[75%] border px-3.5 py-2.5 text-sm ${isMine ? "border-primary/30 bg-primary text-primary-foreground" : "border-border bg-muted"}`}>
                          <p>{msg.body}</p>
                        </div>
                        <span className="mt-1 text-[11px] text-muted-foreground">
                          {msg.sender?.name || (isMine ? "You" : "Participant")}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleSend} className="border-t border-border p-4">
                {errorText && <p className="mb-2 text-xs text-destructive">{errorText}</p>}
                <div className="flex gap-2">
                  <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a message…" aria-label="Message text" />
                  <Button type="submit" disabled={sendMutation.isPending || !draft.trim()}>
                    <Send className="size-4" /> Send
                  </Button>
                </div>
              </form>
            </section>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
