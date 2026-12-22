import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Film, Gift, Loader2, Trash2, Tv } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { normalizeStoredContent } from "@/lib/contentNormalizer";
import type { Content } from "@/lib/mockData";
import { errorMessage } from "@/lib/utils";

interface ReceivedRecommendation {
  id: string;
  sender_id: string;
  production_id: string;
  production_type: string;
  production_data: unknown;
  comment: string | null;
  is_read: boolean;
  created_at: string;
  sender: { username: string | null; avatar_url: string | null } | null;
  content: Content;
}

/** Indicações que os amigos me mandaram (antes a aba ficava sempre vazia). */
export function ReceivedRecommendations({ onOpen }: { onOpen: (content: Content) => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const key = ["received-recommendations", user?.id];

  const { data = [], isLoading } = useQuery({
    queryKey: key,
    enabled: !!user?.id,
    queryFn: async (): Promise<ReceivedRecommendation[]> => {
      const { data: rows, error } = await supabase
        .from("recommendations")
        .select("id, sender_id, production_id, production_type, production_data, comment, is_read, created_at")
        .eq("receiver_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      const senderIds = [...new Set((rows ?? []).map((r) => r.sender_id))];
      const { data: profiles } = senderIds.length
        ? await supabase.from("profiles").select("id, username, avatar_url").in("id", senderIds)
        : { data: [] as { id: string; username: string | null; avatar_url: string | null }[] };
      return (rows ?? []).map((r) => ({
        ...r,
        sender: profiles?.find((p) => p.id === r.sender_id) ?? null,
        content: normalizeStoredContent(r.production_data, { productionId: r.production_id, productionType: r.production_type }),
      }));
    },
  });

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("recommendations").update({ is_read: true }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("recommendations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Indicação removida" });
      queryClient.invalidateQueries({ queryKey: key });
    },
    onError: (error) => toast({ title: "Erro", description: errorMessage(error), variant: "destructive" }),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Gift className="h-12 w-12 text-muted-foreground/50 mb-4" />
          <h4 className="font-medium mb-2">Nenhuma indicação ainda</h4>
          <p className="text-sm text-muted-foreground">
            Quando seus amigos indicarem filmes e séries, eles aparecerão aqui.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <ul className="space-y-3" aria-label="Indicações recebidas">
      {data.map((rec) => {
        const isMovie = rec.content.type === "movie";
        const name = rec.sender?.username || "Um amigo";
        return (
          <li key={rec.id} className={`flex items-start gap-3 rounded-lg border p-3 ${rec.is_read ? "bg-card" : "border-primary/30 bg-primary/5"}`}>
            <button
              type="button"
              className="flex min-w-0 flex-1 items-start gap-3 text-left"
              onClick={() => {
                if (!rec.is_read) markRead.mutate(rec.id);
                onOpen(rec.content);
              }}
            >
              <Avatar className="h-16 w-11 flex-shrink-0 rounded-md bg-muted">
                <AvatarImage src={rec.content.posterUrl} alt={rec.content.title} className="object-cover" loading="lazy" />
                <AvatarFallback className="rounded-md bg-muted">
                  {isMovie ? <Film className="h-5 w-5 text-muted-foreground" /> : <Tv className="h-5 w-5 text-muted-foreground" />}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground break-words">{rec.content.title}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground break-words">
                  Indicado por <span className="font-medium text-foreground/80">{name}</span> · {formatDistanceToNow(new Date(rec.created_at), { addSuffix: true, locale: ptBR })}
                </span>
                {rec.comment && <span className="mt-1.5 block text-xs italic text-muted-foreground line-clamp-3 break-words">"{rec.comment}"</span>}
                {!rec.is_read && <span className="mt-1 block text-xs font-medium text-primary">Nova</span>}
              </span>
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 flex-shrink-0 text-muted-foreground hover:text-destructive"
              onClick={() => remove.mutate(rec.id)}
              disabled={remove.isPending && remove.variables === rec.id}
              aria-label={`Remover indicação de ${rec.content.title}`}
              title="Remover indicação"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
