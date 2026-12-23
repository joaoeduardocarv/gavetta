import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useState } from "react";
import { UserCheck, UserX, UserPlus, Loader2, Ban } from "lucide-react";
import { BlockUserDialog } from "@/components/BlockUserDialog";
import { useFriendships, FriendProfile } from "@/hooks/useFriendships";
import { resolveAvatarSrc } from "@/components/AvatarPickerDialog";

export function FriendRequestsCard() {
  const { pendingRequests, pendingLoading, acceptRequest, rejectRequest } = useFriendships();
  const [toBlock, setToBlock] = useState<{ id: string; username: string | null } | null>(null);

  if (pendingLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (pendingRequests.length === 0) {
    return null;
  }

  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <UserPlus className="h-4 w-4 text-primary" />
          Pedidos de Amizade ({pendingRequests.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {pendingRequests.map((request) => (
          <div
            key={request.friendship_id}
            className="flex items-center gap-3 p-3 bg-background rounded-lg border"
          >
            <Avatar className="h-10 w-10">
              <AvatarImage src={resolveAvatarSrc(request.avatar_url)} alt={request.username || ""} />
              <AvatarFallback className="bg-primary/10 text-primary text-xs">
                {request.username?.slice(0, 2).toUpperCase() || "??"}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm break-words">
                {request.username || "Usuário sem nome"}
              </p>
              <p className="text-xs text-muted-foreground">
                Quer ser seu amigo
              </p>
            </div>
            <div className="flex flex-shrink-0 gap-1">
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-100"
                onClick={() => acceptRequest.mutate(request.friendship_id)}
                disabled={acceptRequest.isPending}
                title="Aceitar amizade"
                aria-label="Aceitar amizade"
              >
                <UserCheck className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => rejectRequest.mutate(request.friendship_id)}
                disabled={rejectRequest.isPending}
                title="Recusar"
                aria-label="Recusar amizade"
              >
                <UserX className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                onClick={() => setToBlock({ id: request.id, username: request.username })}
                title="Bloquear"
                aria-label={`Bloquear ${request.username || "usuário"}`}
              >
                <Ban className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
      <BlockUserDialog target={toBlock} onOpenChange={(open) => { if (!open) setToBlock(null); }} />
    </Card>
  );
}
