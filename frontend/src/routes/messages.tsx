import { useEffect, useLayoutEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, MessageCircle, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SiteFooter, SiteHeader } from "@/components/marketplace/shared";
import { useAuth } from "@/hooks/use-auth";
import { readStoredSessionUser } from "@/hooks/use-session";
import { workflowApi, type ConversationDto, type MessageDto } from "@/lib/workflow-api";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function readCache<T>(key: string | null): T | undefined {
  if (!key || typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

function writeCache<T>(key: string | null, value: T) {
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors.
  }
}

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
  const isVendor = user?.roles?.some((r) => String(r).toUpperCase() === "VENDOR") ?? false;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [errorText, setErrorText] = useState("");

  const conversationsCacheKey = user?.id ? `bmv_conversations_${user.id}` : null;
  const conversationsQuery = useQuery({
    queryKey: ["conversations"],
    queryFn: async () => {
      const res = await workflowApi.listConversations();
      writeCache(conversationsCacheKey, res);
      return res;
    },
    staleTime: 30_000,
    refetchInterval: 5_000,
    refetchOnWindowFocus: false,
    enabled: isAuthenticated,
    retry: false,
  });

  useIsomorphicLayoutEffect(() => {
    const uid = user?.id ?? readStoredSessionUser()?.id;
    const convKey = uid ? `bmv_conversations_${uid}` : null;
    const cachedConvs = convKey ? readCache<{ items: ConversationDto[] }>(convKey) : undefined;
    if (cachedConvs && !queryClient.getQueryData(["conversations"])) {
      queryClient.setQueryData(["conversations"], cachedConvs);
    }
    const firstId = selectedId ?? cachedConvs?.items?.[0]?.id ?? null;
    if (firstId && !queryClient.getQueryData(["messages", firstId])) {
      const cachedMsgs = readCache<{ items: MessageDto[] }>(`bmv_messages_${firstId}`);
      if (cachedMsgs) queryClient.setQueryData(["messages", firstId], cachedMsgs);
    }
  }, [queryClient, selectedId, user?.id]);

  const conversations = conversationsQuery.data?.items ?? [];
  const activeId = selectedId ?? conversations[0]?.id ?? null;
  const activeConv = conversations.find((conv) => conv.id === activeId) ?? null;

  function getConversationTitle(conv: ConversationDto) {
    return isVendor
      ? conv.consumer?.name || conv.vendor?.businessName || "Client conversation"
      : conv.vendor?.businessName || conv.consumer?.name || "Conversation";
  }

  function getInitials(name: string) {
    return name
      .split(" ")
      .map((part) => part.charAt(0))
      .join("")
      .slice(0, 2)
      .toUpperCase() || "C";
  }

  const messagesCacheKey = activeId ? `bmv_messages_${activeId}` : null;
  const messagesQuery = useQuery({
    queryKey: ["messages", activeId],
    queryFn: async () => {
      const res = await workflowApi.listMessages(activeId!);
      writeCache(messagesCacheKey, res);
      return res;
    },
    staleTime: 15_000,
    refetchInterval: 5_000,
    refetchOnWindowFocus: false,
    enabled: Boolean(isAuthenticated && activeId),
    retry: false,
  });

  useIsomorphicLayoutEffect(() => {
    if (activeId && messagesCacheKey && !queryClient.getQueryData(["messages", activeId])) {
      const cached = readCache<{ items: MessageDto[] }>(messagesCacheKey);
      if (cached) queryClient.setQueryData(["messages", activeId], cached);
    }
  }, [activeId, messagesCacheKey, queryClient]);

  const threadMessages = messagesQuery.data?.items ?? [];

  function prefetchThread(conversationId: string) {
    void queryClient.prefetchQuery({
      queryKey: ["messages", conversationId],
      queryFn: async () => {
        const res = await workflowApi.listMessages(conversationId);
        writeCache(`bmv_messages_${conversationId}`, res);
        return res;
      },
      staleTime: 15_000,
    });
  }

  const sendMutation = useMutation({
    mutationFn: (body: string) => workflowApi.sendMessage(activeId!, body),
    onMutate: async (body: string) => {
      if (!activeId) return;
      await queryClient.cancelQueries({ queryKey: ["messages", activeId] });
      const previous = queryClient.getQueryData<{ items: MessageDto[] }>(["messages", activeId]);
      const optimistic: MessageDto = {
        id: `temp-${Date.now()}`,
        conversationId: activeId,
        senderId: user?.id || "me",
        body,
        createdAt: new Date().toISOString(),
        sender: { id: user?.id || "me", name: user?.name || "You" },
      };
      const next = { items: [...(previous?.items ?? []), optimistic] };
      queryClient.setQueryData(["messages", activeId], next);
      writeCache(messagesCacheKey, next);
      setDraft("");
      setErrorText("");
      return { previous };
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["messages", activeId] });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (err, _body, context) => {
      if (context?.previous && activeId) {
        queryClient.setQueryData(["messages", activeId], context.previous);
        writeCache(messagesCacheKey, context.previous);
      }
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
            <Link to={isVendor ? "/vendor/dashboard" : "/explore"} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" /> {isVendor ? "Back to studio" : "Back to explore"}
            </Link>
            <h1 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">Messages</h1>
          </div>
        </div>

        {authLoading || (isAuthenticated && conversationsQuery.isLoading && conversations.length === 0) ? (
          <div className="grid min-h-[520px] border border-border bg-card md:grid-cols-[320px_minmax(0,1fr)]" aria-busy="true">
            <div className="space-y-3 border-b border-border p-4 md:border-b-0 md:border-r">
              <div className="h-16 animate-pulse rounded-sm bg-muted" />
              <div className="h-16 animate-pulse rounded-sm bg-muted" />
              <div className="h-16 animate-pulse rounded-sm bg-muted" />
            </div>
            <div className="flex flex-col justify-between p-5">
              <div className="space-y-3">
                <div className="h-10 w-2/3 animate-pulse rounded-sm bg-muted" />
                <div className="ml-auto h-10 w-1/2 animate-pulse rounded-sm bg-muted" />
              </div>
              <div className="h-10 animate-pulse rounded-sm bg-muted" />
            </div>
          </div>
        ) : !isAuthenticated ? (
          <div className="border border-border bg-card p-8 text-center">
            <MessageCircle className="mx-auto size-8 text-primary" />
            <h2 className="mt-3 font-serif text-2xl">Sign in to view your conversations</h2>
            <Button className="mt-5" asChild><Link to="/login">Sign in</Link></Button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="border border-dashed border-border bg-card p-10 text-center">
            <h2 className="font-serif text-2xl">No conversations yet</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {isVendor ? "Messages from clients who enquire about your services will appear here." : "Send an enquiry from any vendor profile to start chatting."}
            </p>
            <Button className="mt-5" variant="outline" asChild>
              <Link to={isVendor ? "/vendor/dashboard" : "/explore"}>
                {isVendor ? "Open Vendor Studio" : "Explore vendors"}
              </Link>
            </Button>
          </div>
        ) : (
          <div className="grid min-h-[540px] border border-border bg-card shadow-marketplace md:grid-cols-[330px_minmax(0,1fr)]">
            <aside className="divide-y divide-border border-b border-border bg-background/40 md:border-b-0 md:border-r">
              {conversations.map((conv) => {
                const title = getConversationTitle(conv);
                const initials = getInitials(title);
                const active = conv.id === activeId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    aria-current={active ? "true" : undefined}
                    onClick={() => setSelectedId(conv.id)}
                    onMouseEnter={() => prefetchThread(conv.id)}
                    onFocus={() => prefetchThread(conv.id)}
                    className={`flex w-full items-start gap-3 border-l-[3px] px-4 py-4 text-left transition-all ${
                      active
                        ? "border-l-primary bg-primary/10"
                        : "border-l-transparent hover:bg-muted/60"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                        active
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "border border-border bg-secondary text-secondary-foreground"
                      }`}
                    >
                      {initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className={`truncate ${active ? "font-semibold text-primary" : "font-medium text-foreground"}`}>
                          {title}
                        </p>
                        {active && <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        {conv.enquiry?.eventType || "Event enquiry"}
                      </p>
                      {conv.lastMessagePreview && (
                        <p className={`mt-1 truncate text-xs ${active ? "text-foreground/85" : "text-muted-foreground"}`}>
                          {conv.lastMessagePreview}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </aside>

            <section className="flex flex-col">
              {activeConv && (
                <div className="flex items-center justify-between gap-3 border-b border-border bg-card px-5 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                      {getInitials(getConversationTitle(activeConv))}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-serif text-lg font-medium text-foreground">
                        {getConversationTitle(activeConv)}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {activeConv.enquiry?.eventType || "Event enquiry"}
                        {activeConv.enquiry?.status ? ` · ${activeConv.enquiry.status}` : ""}
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/bookings">Bookings & Quotes</Link>
                  </Button>
                </div>
              )}
              <div className="flex-1 space-y-3 overflow-y-auto p-5">
                {messagesQuery.isLoading && threadMessages.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Loading messages…</p>
                ) : threadMessages.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No messages yet. Say hello below.</p>
                ) : (
                  threadMessages.map((msg) => {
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
